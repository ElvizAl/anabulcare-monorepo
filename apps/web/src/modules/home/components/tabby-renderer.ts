// The bundled GLB uses rigid joints, one indexed primitive per mesh and vertex colours.
type Joint = { name: string; translation: number[]; children?: number[]; mesh?: number };
type Model = {
  nodes: Joint[];
  meshes: {
    primitives: {
      attributes: { POSITION: number; NORMAL: number; COLOR_0: number };
      indices: number;
    }[];
  }[];
  accessors: { bufferView: number; count: number }[];
  bufferViews: { byteOffset: number }[];
};

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 color;
uniform mat4 model;
out vec3 tint;
out vec3 n;
out vec3 world;
void main(){
 world=(model*vec4(position,1.)).xyz;
 gl_Position=vec4((world.x+.27)/2.55,(world.y-.03)/1.70,-world.z*.35,1.);
 tint=color.rgb;
 n=mat3(model)*normal;
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 tint;
in vec3 n;
in vec3 world;
out vec4 pixel;
void main(){
 vec3 N=normalize(n);
 float key=max(0.,dot(N,normalize(vec3(-.52,.75,.65))));
 float rim=pow(1.-abs(N.z),3.);
 float shade=smoothstep(-.48,-.25,world.y)*(1.-smoothstep(-.26,-.05,world.y));
 vec3 light=vec3(.52,.47,.43)+key*vec3(.66,.68,.72);
 vec3 rgb=tint*light*(1.-.28*shade)+rim*.12*vec3(1.,.82,.61);
 pixel=vec4(pow(rgb,vec3(.4545)),1.);
}`;

export function createTabby(gl: WebGL2RenderingContext, data: ArrayBuffer) {
  const size = new DataView(data).getUint32(12, true);
  const model: Model = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)));
  const bytes = new Uint8Array(data, 28 + size);
  const cleanup: (() => void)[] = [];
  const dispose = () =>
    cleanup
      .splice(0)
      .reverse()
      .forEach((fn) => fn());
  try {
    const program = gl.createProgram()!;
    cleanup.push(() => gl.deleteProgram(program));
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      cleanup.push(() => gl.deleteShader(shader));
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader) ?? "Shader failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error("Program failed");
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const uniform = gl.getUniformLocation(program, "model");
    // WebGL requires separate buffers for vertex and index data.
    function upload(target: number) {
      const buffer = gl.createBuffer();
      cleanup.push(() => gl.deleteBuffer(buffer));
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, bytes, gl.STATIC_DRAW);
      return buffer;
    }
    upload(gl.ARRAY_BUFFER);
    const indices = upload(gl.ELEMENT_ARRAY_BUFFER);
    const offset = (id: number) => model.bufferViews[model.accessors[id].bufferView].byteOffset;
    const meshes = model.meshes.map((mesh) => {
      const { attributes: a, indices: id } = mesh.primitives[0];
      const vao = gl.createVertexArray();
      cleanup.push(() => gl.deleteVertexArray(vao));
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      [a.POSITION, a.NORMAL, a.COLOR_0].forEach((attr, k) => {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(
          k,
          k === 2 ? 4 : 3,
          k === 2 ? gl.UNSIGNED_BYTE : gl.FLOAT,
          k === 2,
          0,
          offset(attr),
        );
      });
      return { vao, count: model.accessors[id].count, start: offset(id) };
    });
    const matrices = model.nodes.map(() => new DOMMatrix());
    const identity = new DOMMatrix();
    let firstFrame = true;
    function draw(t: number, x: number, y: number, blink: number, pet: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const breath = Math.sin(t * 2.65);
      function visit(index: number, parent: DOMMatrix) {
        const joint = model.nodes[index];
        const [a, b, c] = joint.translation;
        const m = matrices[index];
        m.m11 = m.m22 = m.m33 = 1;
        m.m12 = m.m13 = m.m21 = m.m23 = m.m31 = m.m32 = m.m41 = m.m42 = m.m43 = 0;
        m.translateSelf(a, b, c);
        const name = joint.name;
        if (name === "Head") {
          m.translateSelf(0, 0.018 * breath + 0.05 * pet, 0);
          m.rotateSelf(-4 - y * 12 - 7 * pet, -6 + x * 18, 2 * Math.sin(t * 0.81) - 5 * pet);
        } else if (name === "Chest")
          m.scaleSelf(1 + 0.009 * breath, 1 + 0.016 * breath, 1 + 0.012 * breath);
        else if (name.startsWith("Ear")) {
          const side = Math.sign(a);
          const twitch = Math.pow(Math.max(0, Math.cos(t * 1.27 + side)), 46);
          m.rotateSelf(0, 0, -side * (twitch * 11 + pet * 8));
        } else if (name.startsWith("Eye")) m.scaleSelf(1, 1 - 0.97 * blink, 1);
        else if (name.startsWith("Pupil")) m.translateSelf(0.032 * x, 0.026 * y, 0);
        else if (name.startsWith("Tail")) {
          const i = Number(name.slice(4));
          m.rotateSelf(0, 0, Math.sin(t * 1.55 - 0.18 * i) * (1.65 + pet) + 0.4);
        }
        m.preMultiplySelf(parent);
        if (joint.mesh !== undefined) {
          const mesh = meshes[joint.mesh];
          gl.bindVertexArray(mesh.vao);
          gl.uniformMatrix4fv(uniform, false, m.toFloat32Array());
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, mesh.start);
        }
        joint.children?.forEach((child) => visit(child, m));
      }
      visit(0, identity);
      if (firstFrame) {
        firstFrame = false;
        if (gl.getError() !== gl.NO_ERROR) throw Error("Cannot render tabby");
      }
    }
    return { draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
