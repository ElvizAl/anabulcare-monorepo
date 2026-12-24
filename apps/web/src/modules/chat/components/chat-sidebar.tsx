import { LoadingDots } from "@/shared/components/loading-dots";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anvia/ui/components/dropdown-menu";
import {
  Settings,
  UserRound,
  Sun,
  Moon,
  ChevronsUpDown,
  ArrowLeft,
  MessageSquare,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Cat,
  Ellipsis,
  LogOut,
  PanelLeft,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import type { ChatAction, ChatConversation } from "../types/chat.types";

function groupLabel(date: string) {
  const d = new Date(date),
    today = new Date();
  const diff =
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
      Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) /
    86400000;
  return diff <= 0
    ? "Hari ini"
    : diff === 1
      ? "Kemarin"
      : diff < 7
        ? "7 hari terakhir"
        : diff < 30
          ? "30 hari terakhir"
          : "Lebih lama";
}

export function ChatSidebar({
  name,
  email,
  dark,
  toggleTheme,
  collapsed = false,
  focusRequest,
  openSearch,
  conversations,
  activeId,
  disabled,
  loading,
  onClose,
  onSelect,
  onRetry,
  onSignOut,
  onChange,
  search,
  setSearch,
  archived,
  onToggleArchive,
  more,
  loadingMore,
  onMore,
  moreError,
}: {
  name: string;
  email: string;
  dark: boolean;
  toggleTheme: () => void;
  collapsed?: boolean;
  focusRequest: number;
  openSearch: () => void;
  conversations: ChatConversation[];
  activeId: string | null;
  disabled: boolean;
  loading: boolean;
  onClose: () => void;
  onSelect: (id: string | null) => void;
  onRetry?: () => void;
  onSignOut?: () => void | Promise<void>;
  search: string;
  setSearch: (q: string) => void;
  archived: boolean;
  onToggleArchive: () => void;
  more: boolean;
  loadingMore: boolean;
  onMore: () => void;
  moreError: boolean;
  onChange: (action: ChatAction) => Promise<boolean>;
}) {
  const [panel, setPanel] = useState<"profile" | "settings" | null>(null);
  const info = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const popup = "ac ac-popup" + (dark ? " ac-dark" : "");
  useEffect(() => {
    if (panel) info.current?.showModal();
  }, [panel]);
  useEffect(() => {
    if (!focusRequest) return;
    const frame = requestAnimationFrame(() => {
      if (searchInput.current?.offsetWidth) searchInput.current.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  const [dialog, setDialog] = useState<
    { chat: ChatConversation; remove: boolean } | { chat: null; remove: true } | null
  >(null);
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog) modal.current?.showModal();
  }, [dialog]);
  const groups = new Map<string, ChatConversation[]>();
  for (const c of conversations) {
    const label = c.pinnedAt ? "Disematkan" : groupLabel(c.updatedAt);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(c);
  }
  return (
    <div className="ac-side" data-rail={collapsed}>
      <div className="ac-brand">
        <Link to="/">
          <span className="ac-logo">
            <Cat size={21} />
          </span>
          AnabulCare
        </Link>
        <button
          className="ac-icon"
          title={collapsed ? "Buka sidebar" : "Tutup sidebar"}
          aria-label={collapsed ? "Buka sidebar" : "Tutup sidebar"}
          onClick={onClose}
        >
          <PanelLeft size={18} />
        </button>
      </div>
      <button
        className="ac-new"
        title="Chat baru (Ctrl+Shift+O)"
        aria-label="Chat baru"
        disabled={disabled}
        onClick={() => {
          setSearch("");
          if (archived) onToggleArchive();
          onSelect(null);
        }}
      >
        <SquarePen size={17} />
        <span>Chat baru</span>
        <kbd>Ctrl ⇧ O</kbd>
      </button>
      {collapsed ? (
        <button
          className="ac-cats"
          title="Cari chat (Ctrl+K)"
          aria-label="Cari chat"
          onClick={openSearch}
        >
          <Search size={18} />
        </button>
      ) : (
        <label className="ac-search">
          <Search size={17} />
          <input
            ref={searchInput}
            type="search"
            maxLength={100}
            aria-label="Cari chat"
            placeholder="Cari chat"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />

          {!search && <kbd>Ctrl K</kbd>}
        </label>
      )}
      <Link className="ac-cats" to="/cats" title="Kucingku" aria-label="Kucingku">
        <Cat size={18} />
        <span>Kucingku</span>
      </Link>
      {!collapsed && archived && (
        <button className="ac-cats ac-back" onClick={onToggleArchive}>
          <ArrowLeft size={16} />
          Arsip · Kembali ke chat
        </button>
      )}
      <nav hidden={collapsed} aria-label="Riwayat chat">
        {loading && (
          <div className="ac-skeleton" role="status" aria-label="Memuat chat">
            {[78, 95, 62, 84, 71].map((width) => (
              <i key={width} style={{ width: width + "%" }} />
            ))}
          </div>
        )}
        {onRetry ? (
          <button onClick={onRetry}>Coba muat ulang</button>
        ) : (
          !loading &&
          !groups.size && (
            <small>
              {search
                ? "Chat tidak ditemukan"
                : archived
                  ? "Arsip kosong"
                  : "Belum ada riwayat chat"}
            </small>
          )
        )}
        {[...groups].map(([label, items]) => (
          <section key={label}>
            <h3>
              {label === "Disematkan" && <Pin size={12} />} {label}
            </h3>
            {items.map((chat) => (
              <div key={chat.id} className="ac-row" data-current={activeId === chat.id}>
                <button
                  disabled={disabled}
                  title={chat.title}
                  aria-current={activeId === chat.id ? "page" : undefined}
                  onClick={() => {
                    onSelect(chat.id);
                  }}
                >
                  {chat.photoUrl ? (
                    <img src={chat.photoUrl} alt={chat.catName ?? ""} />
                  ) : chat.catId ? (
                    <Cat size={16} />
                  ) : (
                    <MessageSquare size={15} />
                  )}
                  <span>{chat.title}</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="ac-icon"
                    disabled={disabled}
                    aria-label={"Opsi " + chat.title}
                  >
                    <Ellipsis size={17} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className={popup} align="end">
                    <DropdownMenuItem
                      disabled={disabled}
                      onClick={() => {
                        void onChange({ type: "pin", id: chat.id, pinned: !chat.pinnedAt });
                      }}
                    >
                      {chat.pinnedAt ? (
                        <>
                          <PinOff size={14} />
                          Lepas sematan
                        </>
                      ) : (
                        <>
                          <Pin size={14} />
                          Sematkan
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={disabled}
                      onClick={() => {
                        void onChange({ type: "archive", id: chat.id, archived: !chat.archivedAt });
                      }}
                    >
                      {chat.archivedAt ? (
                        <>
                          <ArchiveRestore size={14} />
                          Keluarkan dari arsip
                        </>
                      ) : (
                        <>
                          <Archive size={14} />
                          Arsipkan
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        setDialog({ chat, remove: false });
                      }}
                    >
                      <Pencil size={14} />
                      Ubah judul
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="ac-danger"
                      onClick={() => {
                        setDialog({ chat, remove: true });
                      }}
                    >
                      <Trash2 size={14} />
                      Hapus
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </section>
        ))}
        {more && (
          <button className="ac-more" disabled={loadingMore || disabled} onClick={onMore}>
            {loadingMore ? (
              <LoadingDots label="Memuat chat lainnya" />
            ) : moreError ? (
              "Coba lagi"
            ) : (
              "Muat chat lainnya"
            )}
          </button>
        )}
      </nav>
      <DropdownMenu>
        <DropdownMenuTrigger className="ac-account" title={name} aria-label="Menu akun">
          <span>{name.slice(0, 1).toUpperCase()}</span>
          <strong>{name}</strong>
          <ChevronsUpDown size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent className={popup} side="top" align="start" sideOffset={8}>
          <DropdownMenuItem onClick={() => setPanel("profile")}>
            <UserRound />
            Profil saya
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPanel("settings")}>
            <Settings />
            Pengaturan
          </DropdownMenuItem>
          <DropdownMenuItem onClick={toggleTheme}>
            {dark ? <Sun /> : <Moon />}
            {dark ? "Mode terang" : "Mode gelap"}
          </DropdownMenuItem>
          <hr />
          <DropdownMenuItem
            disabled={disabled}
            onClick={() => {
              if (collapsed) onClose();
              onToggleArchive();
            }}
          >
            <Archive />
            {archived ? "Kembali ke chat" : "Chat yang diarsipkan"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="ac-danger"
            disabled={disabled || saving}
            onClick={() => {
              setConfirmation("");
              setDialog({ chat: null, remove: true });
            }}
          >
            <Trash2 />
            Hapus semua chat
          </DropdownMenuItem>
          <hr />
          <DropdownMenuItem
            disabled={disabled || saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSignOut?.();
              } finally {
                setSaving(false);
              }
            }}
          >
            <LogOut />
            Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {panel && (
        <dialog ref={info} aria-labelledby="account-heading" onCancel={() => setPanel(null)}>
          <h2 id="account-heading">
            {panel === "profile" ? "Profil saya" : "Pengaturan"}
            <button className="ac-icon" aria-label="Tutup" onClick={() => setPanel(null)}>
              <X size={17} />
            </button>
          </h2>
          {panel === "profile" ? (
            <>
              <strong>{name}</strong>
              <p>{email}</p>
            </>
          ) : (
            <>
              <button className="ac-cats" onClick={toggleTheme}>
                {dark ? <Sun size={16} /> : <Moon size={16} />}
                {dark ? "Gunakan mode terang" : "Gunakan mode gelap"}
              </button>
              <button
                className="ac-cats ac-desktop"
                onClick={() => {
                  setPanel(null);
                  onClose();
                }}
              >
                <PanelLeft size={16} />
                {collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              </button>
              <p>
                Cari chat · Ctrl + K<br />
                Chat baru · Ctrl + Shift + O
              </p>
            </>
          )}
        </dialog>
      )}
      {dialog && (
        <dialog
          ref={modal}
          aria-labelledby="edit-title"
          onCancel={(e) => {
            if (saving) e.preventDefault();
            else setDialog(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
              if (
                saving ||
                (!dialog.chat && confirmation !== "HAPUS") ||
                (!dialog.remove && !title)
              )
                return;
              setSaving(true);
              try {
                if (
                  await onChange(
                    !dialog.chat
                      ? { type: "removeAll" }
                      : dialog.remove
                        ? { type: "remove", id: dialog.chat.id }
                        : { type: "rename", id: dialog.chat.id, title },
                  )
                )
                  setDialog(null);
              } finally {
                setSaving(false);
              }
            }}
          >
            <h2 id="edit-title">
              {!dialog.chat
                ? "Hapus semua chat?"
                : dialog.remove
                  ? "Hapus chat?"
                  : "Ubah judul chat"}
              <button
                type="button"
                disabled={saving}
                aria-label="Tutup"
                className="ac-icon"
                onClick={() => setDialog(null)}
              >
                <X size={18} />
              </button>
            </h2>
            {!dialog.chat ? (
              <>
                <p>
                  Semua percakapan, termasuk chat yang disematkan dan diarsipkan, akan dihapus
                  permanen. Tindakan ini tidak dapat dibatalkan.
                </p>
                <label>
                  Ketik <strong>HAPUS</strong> untuk melanjutkan.
                  <input
                    required
                    autoComplete="off"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    disabled={saving}
                  />
                </label>
              </>
            ) : dialog.remove ? (
              <p>Chat “{dialog.chat.title}” dan riwayat skrining terkait akan dihapus permanen.</p>
            ) : (
              <input
                name="title"
                aria-label="Judul"
                required
                maxLength={100}
                defaultValue={dialog.chat.title}
              />
            )}
            <footer>
              <button disabled={saving} type="button" onClick={() => setDialog(null)}>
                Batal
              </button>
              <button
                className={dialog.remove ? "ac-delete" : "ac-save"}
                disabled={saving || (!dialog.chat && confirmation !== "HAPUS")}
              >
                {!dialog.chat ? "Hapus semua" : dialog.remove ? "Hapus" : "Simpan"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  );
}
