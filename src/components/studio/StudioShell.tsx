"use client";

import Link from "next/link";
import { createContext, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  ChevronRight,
  Clapperboard,
  Compass,
  CreditCard,
  FolderOpen,
  Mic,
  Layers,
  Menu,
  PanelLeft,
  Shirt,
  UserRound,
  X,
} from "lucide-react";
import {
  studioHref,
  type StudioSession,
  type StudioView,
} from "@/lib/brands/fashion-studio";
import s from "./studio.module.css";

export const FrameContext = createContext<{
  frame: string;
  chooseFrame: (id: string) => void;
} | null>(null);

const items = [
  { view: "explore", label: "Explore", icon: Compass },
  { view: "projects", label: "My projects", icon: FolderOpen },
  { view: "campaign", label: "Create campaign", icon: Layers },
  { view: "photo", label: "AI Photography", icon: Camera },
  { view: "video", label: "AI Video", icon: Clapperboard },
  { view: "ugc", label: "UGC Ads", icon: Mic },
] as const;
const logo = (
  <Link href="/" className={s.logo} aria-label="WearBrief home">
    Wear<i>Brief</i>.
  </Link>
);

export function StudioShell({
  session,
  view,
  preset,
  projectId,
  source,
  children,
}: {
  session: StudioSession;
  view: StudioView;
  preset: string;
  projectId: string;
  source: string;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const guide = useRef<HTMLDialogElement>(null);
  const [compact, setCompact] = useState(false);
  const [frame, chooseFrame] = useState(source);
  const router = useRouter();
  const { workspace, signedIn, memberships } = session;
  const next = encodeURIComponent(
    studioHref(view, workspace, projectId, preset, source),
  );
  const name = memberships.find((m) => m.id === workspace)?.name || "My studio";
  const sidebar = (
    <div className={s.sideContent}>
      <div className={s.brandRow}>
        {logo}
        <button
          type="button"
          className={s.mobile}
          aria-label="Close menu"
          onClick={() => menu.current?.close()}
        >
          <X size={22} />
        </button>
      </div>
      {memberships.length > 1 && (
        <select
          aria-label="Switch workspace"
          value={workspace}
          onChange={(e) => {
            menu.current?.close();
            router.push(studioHref("explore", e.target.value));
          }}
        >
          {memberships.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      <nav aria-label="Studio navigation" className={s.links}>
        {["Workspace", "Create"].map((label, i) => (
          <div key={label}>
            <span className={s.sectionLabel}>{label}</span>
            {items
              .slice(i ? 2 : 0, i ? undefined : 2)
              .map(({ view: key, label, icon: Icon }) => (
                <Link
                  key={key}
                  prefetch={false}
                  href={
                    i
                      ? studioHref(
                          key,
                          workspace,
                          projectId,
                          key === "video" &&
                            (!frame || /^director(?:-|$)/.test(preset))
                            ? /^director(?:-|$)/.test(preset)
                              ? preset
                              : "director"
                            : "",
                          frame,
                        )
                      : studioHref(key, workspace)
                  }
                  aria-current={view === key ? "page" : undefined}
                  onClick={() => menu.current?.close()}
                >
                  <Icon size={18} />
                  {label}
                </Link>
              ))}
          </div>
        ))}
      </nav>
      <div className={s.sideEnd}>
        <button
          type="button"
          className={s.mobile}
          onClick={() => {
            menu.current?.close();
            guide.current?.showModal();
          }}
        >
          <BookOpen size={18} />
          Studio guide
        </button>
        <Link href="/personal">
          <Shirt size={18} />
          Outfit planner
          <ArrowUpRight size={14} />
        </Link>
        <Link
          href={
            signedIn
              ? "/brands/billing" + (workspace ? "?workspace=" + workspace : "")
              : "/brands/pricing"
          }
        >
          <CreditCard size={18} />
          {signedIn ? "Billing & plan" : "Pricing"}
        </Link>
        <div className={s.fine}>
          <Link href="/contact">Support</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </div>
    </div>
  );
  return (
    <div className={s.app} data-compact={compact}>
      <aside className={s.side}>{sidebar}</aside>
      <dialog
        ref={menu}
        className={s.drawer}
        aria-label="Studio menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) menu.current?.close();
        }}
      >
        {sidebar}
      </dialog>
      <div className={s.surface}>
        <header className={s.top}>
          <div className={s.desktop}>
            <button
              type="button"
              aria-label={compact ? "Show sidebar" : "Hide sidebar"}
              aria-expanded={!compact}
              className={s.icon}
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft size={19} />
            </button>
            <span className={s.crumb}>{name}</span>
            <ChevronRight size={13} aria-hidden />
            <span>{items.find((item) => item.view === view)?.label}</span>
          </div>
          <div className={s.mobile}>
            <button
              type="button"
              className={s.icon}
              aria-label="Open menu"
              onClick={() => menu.current?.showModal()}
            >
              <Menu size={21} />
            </button>
            {logo}
          </div>
          <div className={s.tools}>
            <button
              type="button"
              className={s.guide}
              aria-label="Studio guide"
              onClick={() => guide.current?.showModal()}
            >
              <BookOpen size={17} />
              <span>Studio guide</span>
            </button>
            {signedIn ? (
              <Link className={s.outline} href="/account" aria-label="Account">
                <UserRound size={16} />
                <span>Account</span>
              </Link>
            ) : (
              <>
                <Link className={s.signin} href={"/login?next=" + next}>
                  Log in
                </Link>
                <Link className={s.dark} href={"/signup?next=" + next}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </header>
        <div className={s.canvas}>
          {session.unavailable && (
            <p role="alert" className={s.notice}>
              Your workspace could not be loaded.{" "}
              <a href="/brands/dashboard">Try again</a>
            </p>
          )}
          {signedIn && !session.canEdit && (
            <p role="status" className={s.notice}>
              You have view-only access to this workspace.
            </p>
          )}
          <FrameContext.Provider value={{ frame, chooseFrame }}>
            {children}
          </FrameContext.Provider>
        </div>
      </div>
      <dialog className={s.dialog} ref={guide} aria-labelledby="studio-guide">
        <div className={s.row}>
          <h2 id="studio-guide">Your first shoot</h2>
          <button
            className={s.icon}
            aria-label="Close guide"
            onClick={() => guide.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <ol>
          <li>
            <b>Start with a garment.</b> Upload a clear, evenly lit product
            photo or import it from your store.
          </li>
          <li>
            <b>Choose a look.</b> Pick a preset and adjust the framing. You can
            also use your own model reference.
          </li>
          <li>
            <b>Review the result.</b> Check the cut, color and details. Approve
            the photo to download it or use it in AI Video and UGC Ads.
          </li>
          <li>
            <b>Direct the movement.</b> Choose a camera move, or upload an MP4
            of an adult performance to guide the timing.
          </li>
          <li>
            <b>Direct a fashion film.</b> Open AI Fashion Director in AI Video
            to choose a model and location. Approve the opening frame, then
            render directly or review a Kling draft before a separate 1080p
            finish.
          </li>
          <li>
            <b>Give it a voice.</b> Open UGC Ads with the same approved
            portrait. Edit your script, check the delivery and review the
            automatic subtitles.
          </li>
        </ol>
        <p>
          Open a campaign in My projects to download your approved files.
          Uploads and approvals are free. Each generated preview, draft and
          final render has its own price.
        </p>
        <Link
          className={s.dark}
          href={studioHref("photo", workspace)}
          onClick={() => guide.current?.close()}
        >
          Start a photoshoot <ArrowUpRight size={16} />
        </Link>
      </dialog>
    </div>
  );
}
