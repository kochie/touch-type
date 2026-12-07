"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Pixelify_Sans } from "next/font/google";
import clsx from "clsx";
import { toast } from "sonner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faEyeSlash, faXmark } from "@fortawesome/pro-regular-svg-icons";
import Modal from "@/components/Modal";
import { AvatarComposite } from "@/components/avatars/AvatarComposite";
import { AvatarPicker } from "@/components/avatars/AvatarPicker";
import { useSupabase } from "@/lib/supabase-provider";
import { ModalType, useModal } from "@/lib/modal-provider";
import { useSettings, useSettingsDispatch } from "@/lib/settings_hook";
import { isPremiumPlan, usePlan } from "@/lib/plan_hook";
import { metrics } from "@/lib/metrics";
import { useCompanionInternal } from "@/lib/companion/companion-provider";
import {
  clampPoint,
  fromFraction,
  isDrag,
  parseStoredFraction,
  toFraction,
  type Fraction,
  type Point,
} from "@/lib/companion/position";

// The avatar is pixel art, so its speech is set in a pixel font to match.
const pixelFont = Pixelify_Sans({ subsets: ["latin"], display: "swap" });

const SIZE = 72;
const MENU_WIDTH = 176;
const MENU_HEIGHT = 84;
const STORAGE_KEY = "touch-typer-companion-pos";
const SHOWN_ROUTES = new Set(["/", "/code", "/pvp/challenge"]);

const TONE_BORDER = {
  coach: "border-amber-500/60",
  praise: "border-emerald-500/60",
  unlock: "border-violet-500/60",
} as const;

const normalise = (path: string | null) =>
  path && path.length > 1 ? path.replace(/\/+$/, "") : (path ?? "");

export default function Companion() {
  const settings = useSettings();
  const dispatchSettings = useSettingsDispatch();
  const pathname = usePathname();
  const { user, supabase } = useSupabase();
  const isPremium = isPremiumPlan(usePlan());
  const { message, dismiss, setHovering, typing } = useCompanionInternal();

  const visible =
    settings.companion && !!user && SHOWN_ROUTES.has(normalise(pathname));

  const [face, setFace] = useState("classic");
  const [hat, setHat] = useState<string | null>(null);
  const { modal, setModal } = useModal();
  const pickerOpen = modal === ModalType.AVATAR_PICKER;
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(null);
  const [fraction, setFraction] = useState<Fraction>(() => parseStoredFraction(null));
  const [dragPoint, setDragPoint] = useState<Point | null>(null);
  const [playVictory, setPlayVictory] = useState(false);
  const [playDefeat, setPlayDefeat] = useState(false);
  const [menu, setMenu] = useState<Point | null>(null);
  const drag = useRef<{ start: Point; origin: Point; moved: boolean } | null>(null);

  useEffect(() => {
    try {
      setFraction(parseStoredFraction(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      // storage blocked: keep the default position
    }
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Re-read the equipped avatar on every route change so edits made in the
  // Arena hub show up when the player comes back to the typing screen.
  useEffect(() => {
    if (!visible || !user) return;
    let cancelled = false;
    supabase
      .from("profiles")
      .select("equipped_face, equipped_hat")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setFace(data.equipped_face ?? "classic");
        setHat(data.equipped_hat ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, user, supabase, pathname]);

  useEffect(() => {
    if (message?.victory) {
      setPlayDefeat(false);
      setPlayVictory(true);
    } else if (message?.defeat) {
      setPlayVictory(false);
      setPlayDefeat(true);
    }
  }, [message]);

  // The right-click menu closes on any outside press, Escape, or a resize.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-companion-menu]")) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const hideCompanion = useCallback(() => {
    setMenu(null);
    metrics.count("companion.disabled");
    dispatchSettings({ type: "SET_COMPANION", companion: false });
    toast("Companion hidden", {
      description: "Turn it back on in Settings, under Practice.",
    });
  }, [dispatchSettings]);

  const toggleReduceMotion = useCallback(() => {
    setMenu(null);
    metrics.count("settings.reduce_motion_toggled", 1, {
      enabled: !settings.reduceMotion,
    });
    dispatchSettings({
      type: "SET_REDUCE_MOTION",
      reduceMotion: !settings.reduceMotion,
    });
  }, [dispatchSettings, settings.reduceMotion]);

  const saveAvatar = useCallback(
    async (nextFace: string, nextHat: string | null) => {
      if (!user) return;
      const { error } = await supabase
        .from("profiles")
        .update({ equipped_face: nextFace, equipped_hat: nextHat })
        .eq("id", user.id);
      if (error) {
        toast.error("Failed to save avatar");
        throw error;
      }
    },
    [user, supabase],
  );

  const handleFaceChange = useCallback(
    (slug: string) => {
      const prev = face;
      setFace(slug);
      saveAvatar(slug, hat).catch(() => setFace(prev));
    },
    [face, hat, saveAvatar],
  );

  const handleHatChange = useCallback(
    (slug: string | null) => {
      const prev = hat;
      setHat(slug);
      saveAvatar(face, slug).catch(() => setHat(prev));
    },
    [face, hat, saveAvatar],
  );

  const closePicker = useCallback(() => {
    setModal(ModalType.NONE);
    // Once the dialog has finished leaving, make sure nothing is left holding
    // focus, so the next keystroke goes straight to the typing screen.
    window.setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 250);
  }, [setModal]);

  if (!visible || !viewport) return null;

  const point = dragPoint ?? fromFraction(fraction, viewport, SIZE);

  const dragTarget = (e: React.PointerEvent, d: NonNullable<typeof drag.current>) =>
    clampPoint(
      {
        x: d.origin.x + e.clientX - d.start.x,
        y: d.origin.y + e.clientY - d.start.y,
      },
      viewport,
      SIZE,
    );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      start: { x: e.clientX, y: e.clientY },
      origin: point,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && !isDrag(d.start, { x: e.clientX, y: e.clientY })) return;
    d.moved = true;
    setDragPoint(dragTarget(e, d));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (d.moved) {
      const next = toFraction(dragTarget(e, d), viewport, SIZE);
      setFraction(next);
      setDragPoint(null);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage blocked: the position just won't be remembered
      }
      metrics.count("companion.dragged");
    } else {
      setModal(ModalType.AVATAR_PICKER);
      metrics.count("companion.clicked");
    }
  };

  const onPointerCancel = () => {
    drag.current = null;
    setDragPoint(null);
  };

  const above = point.y > 130;
  const alignRight = point.x + SIZE / 2 > viewport.w / 2;

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-50">
        <div
          className="absolute"
          style={{ left: point.x, top: point.y, width: SIZE, height: SIZE }}
        >
          {/*
            A div, not a button: a focusable avatar could be refocused by the
            picker dialog on close, and then Space would reopen the picker in
            the middle of a run.
          */}
          <div
            role="button"
            aria-label="Avatar companion. Click to edit your avatar, drag to move it."
            title="Click to edit your avatar, drag to move me"
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ x: e.clientX, y: e.clientY });
            }}
            className="companion-breathe pointer-events-auto cursor-grab touch-none select-none active:cursor-grabbing"
            style={{ width: SIZE, height: SIZE }}
          >
            <AvatarComposite
              face={face}
              hat={hat}
              size={SIZE}
              motion="idle"
              activity={playDefeat ? "defeat" : typing && !pickerOpen ? "typing" : "idle"}
              onAnimationEnd={() => setPlayDefeat(false)}
              victory={playVictory}
              onVictoryEnd={() => setPlayVictory(false)}
            />
          </div>

          {message && (
            <div
              role="status"
              onMouseEnter={() => setHovering(true)}
              onMouseLeave={() => setHovering(false)}
              className={clsx(
                pixelFont.className,
                "pointer-events-auto absolute w-64 max-w-[calc(100vw-2rem)] rounded-xl border bg-surface py-2.5 pl-3 pr-8 text-sm text-fg shadow-lg",
                TONE_BORDER[message.tone],
                above ? "bottom-full mb-2" : "top-full mt-2",
                alignRight ? "right-0" : "left-0",
              )}
            >
              <span style={{ WebkitFontSmoothing: "none", fontSmooth: "never" } as React.CSSProperties}>
                {message.text}
              </span>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Dismiss"
                onMouseDown={(e) => e.preventDefault()}
                onClick={dismiss}
                className="absolute right-1.5 top-1.5 rounded p-1 text-fg-subtle hover:text-fg"
              >
                <FontAwesomeIcon icon={faXmark} className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      {menu && (
        <div
          data-companion-menu
          role="menu"
          style={{
            left: Math.min(menu.x, viewport.w - MENU_WIDTH - 8),
            top: Math.min(menu.y, viewport.h - MENU_HEIGHT - 8),
            width: MENU_WIDTH,
          }}
          className="fixed z-[55] overflow-hidden rounded-lg border border-line bg-surface py-1 text-sm text-fg shadow-lg"
        >
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={settings.reduceMotion}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleReduceMotion}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-inset"
          >
            Reduce motion
            {settings.reduceMotion && (
              <FontAwesomeIcon icon={faCheck} className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={hideCompanion}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-inset"
          >
            Hide companion
            <FontAwesomeIcon icon={faEyeSlash} className="h-3 w-3" />
          </button>
        </div>
      )}

      <Modal
        open={pickerOpen}
        onClose={closePicker}
        panelClassName="relative transform rounded-2xl bg-slate-950 border border-line shadow-2xl transition-all my-8 w-[46rem] max-w-[calc(100vw-2rem)] overflow-y-auto overflow-x-hidden max-h-[90vh]"
      >
        {user && (
          <AvatarPicker
            userId={user.id}
            currentFace={face}
            currentHat={hat}
            isPremium={isPremium}
            onFaceChange={handleFaceChange}
            onHatChange={handleHatChange}
            onClose={closePicker}
          />
        )}
      </Modal>
    </>
  );
}
