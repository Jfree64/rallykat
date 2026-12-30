"use client";

import s from './index.module.css'
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import Fit from "../acid/Fit";
import LiquidPattern from "../acid/LiquidPattern";
import AccountLink, { useAccount } from "./AccountLink";
import { DESKTOP_QUERY } from "./breakpoint";
import OrganizerTools from "./OrganizerTools";
import { useOrganizer } from "./useOrganizer";

const LINKS = [
  { href: "/", label: "Events" },
  { href: "/players", label: "Players" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/docs", label: "Docs" },
  { href: "/about", label: "About" },
];

function isActive(href: string, pathname: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/events/");
  if (href === "/players" && pathname.startsWith("/u/")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Logo() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 900 900"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id="rk-logo-gradient"
          x1={450.3}
          y1={1130.8}
          x2={450.3}
          y2={629.3}
          gradientTransform="translate(0 1150) scale(1 -1)"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset={0} className={s.logoTop} />
          <stop offset={1} className={s.logoBottom} />
        </linearGradient>
      </defs>
      <g>
        <g className={s.logoInk}>
          <polygon points="298.1 684.5 258.6 684.5 266.3 663.1 289.9 663.1 298.1 684.5" />
          <polygon points="311.8 727.7 244.8 727.7 252.6 706.3 303.7 706.3 311.8 727.7" />
          <polygon points="587.8 684.5 548.3 684.5 556 663.1 579.6 663.1 587.8 684.5" />
          <polygon points="601.8 727.7 534.8 727.7 542.6 706.3 593.7 706.3 601.8 727.7" />
        </g>
        <path
          fill="url(#rk-logo-gradient)"
          d="M104.8,210.7c-4.9.9-9.9,1.7-15,2.6,1.4-2,2.7-4,4.1-6,2,.6,5.7,1.8,10.9,3.4h0ZM346.6,153.7c-20.8,8.2-97,36.6-209.1,58.9,0,0,0,0,.1,0,64.1-4.9,112.7-12.3,144.8-18.4,32.7-6.1,53.9-11.9,63.5-14.7l.7-25.9h0ZM342.4,286.5c-77.6-25-157.7-50.5-205.7-65.7-17,1.3-34.9,2.4-53.8,3.2-.1.2-.2.3-.3.5,64.7,17.2,167.4,47.6,258.6,75.1l1.2-13.1h0ZM343.1,278.3l2.6-90.3c-21.8,6.2-84.4,21.9-188,31.1,48.2,15.3,117.6,37.4,185.4,59.2h0ZM347.5,121.6s-.3-1.7-.9-4c-30.2,11.6-170.6,64.8-247.2,83.1,4.5,1.4,12.1,3.8,22.1,7,126.6-24,210.5-56.6,225.3-62.6l.7-23.4ZM507.9,171.5c4.4,8,12.8,22.9,23.5,41.2-2.2-11.8-7.8-28.8-22-42.7-.5.5-1,1-1.5,1.5ZM483.1,324c18.6,6.2,34.8,11.7,47.6,16.1l.3-16-47.9-57.3v57.1h0ZM483.1,342.8c23.2,7.1,39.9,12.3,47.3,14.6l.2-8.8c-12.5-4.4-28.7-9.9-47.4-16.1v10.3ZM483.1,230.6v23.9l48.1,57.5,1.5-81.2c-13.6-22.9-24.5-42.3-30.4-52.9-19.1,23.9-19.1,52.8-19.1,52.8h0ZM443.4,216.1s-6-19.9-22.7-43c-19.5,20.8-26.2,43-26.2,57.4v64.4c15.9,5.1,31.3,10.2,45.9,15l3-93.8ZM394.5,315.7c16,4.9,31.2,9.5,45.3,13.8l.4-11.3c-14.5-4.8-29.9-9.8-45.7-14.9v12.4h0ZM583.1,320.9l3,17.1-.2,27.2h37.9c-12.8-14.9-26.8-33.9-40.7-54.3v10.1ZM583.2,296.5c17.5,26.3,35.5,51.2,51.3,68.6h5.7l-57-80.2v11.7ZM580.5,217.7l2.8,15v38.5c-.1,0,66.9,94.3,66.9,94.3,2.9.4,5.7,1.1,8.4,2.1l-.8-12.6,16.8-9.4h13.3c-38.3-61.5-88-156.4-107.3-193.7v65.9h0ZM454.5,19.3c-142.5,0-269,67.3-348.6,171.5,32.3-8.3,78.2-22.8,135.2-42.9,47.5-16.8,89.3-32.6,103.3-38-1.7-4.7-4.1-9.1-7.1-9.7v-7.6l36.2-2.7,8,4.5,49.7-1.8,9.8-2.7,25.5-2.2,11.6,2.7,48.3-2.7,10.2-3.1h26.5l7.2,4.5,9.4-.4,10.7,5.4v4l-2.5.6-.2,2.6-4.6,2-2.5,17.3v14c5.2,10.1,33.5,65.1,64.6,121.6,14.1,25.5,34.1,60.9,52.1,89.6h26.5v37c2-1.6,4.1-3.1,6.2-4.5l1.1-12,21.8-15.3h31.8v-13.8l5.1-6.3h4.2v-10.9l5.2-7.4h35.8v19.3h7.7v33.5h20.8c5.3,0,10.5,1.2,15.1,3.3l3.9-3C842.8,168.1,666.3,19.3,454.5,19.3h0ZM47.1,295.1c-18.8,48.1-29.1,100.3-29.1,154.9s1.8,45,5.2,66.7l24.7-16.9.6-38,16.4-15.8h57.6v13.2h12.4v-102.8h78.1l15.9,8.7h82.8,0L47.1,295.1h0ZM71.5,243.2l426.4,121.9h30.6c-35.8-11.1-321.9-99.5-450.3-133.5-2.3,3.8-4.5,7.7-6.7,11.6h0Z"
        />
      </g>
      <g fill="#fff">
        <path d="M698.3,571.8c-2.8,2.6-3.6,6.7-2.1,10.2l154.6,164.3,12.9,13.7c2.5,6.1-1.9,12.7-8.5,12.7h-198.4v-17.6c0-4.9-4-8.8-8.8-8.8h-13.9l-41-107.8c-1.5-4.5-6.8-8.9-12.8-8.9h-28.9c-4.2,0-9.5,2.9-12.2,8.2l-39.5,108.5-.6,1.6c-.2-.6-.4-1.1-.7-1.6-.4-.9-.8-1.7-1.2-2.5l-60.6-109.4c2.3-1.1,4.3-2.3,6.1-3.4l2.4-1.5c25-15.3,59.2-36.3,77.8-87.3v-.2c0,0,.2-.2.2-.2l1-2.9c9.2-25.3,13.5-48.3,12.5-68.1-1.3-26.2-12.4-59.5-55-78.5h164c6.6,0,11,6.7,8.5,12.7l-36.9,87.3c-2.8,6.7,2.6,12.8,8.5,12.8s4.2-.7,6.1-2.4l105.4-96.3c10-9.1,23-14.2,36.5-14.2h89.7c8.3,0,12.3,10.1,6.3,15.8l-171.6,163.9h0Z" />
        <path d="M512,471.4c-1.8-35.6-22.6-60.3-64.7-71.8-12.9-3.6-27.8-5.8-44.7-6.9-3.6-.2-7.3-.4-11-.5-2.8,0-5.7-.1-8.6-.1h-161.1c-6.1,0-10.6,4.3-13.6,9.5L22.1,746.3l-3.8,7c-3.4,9.4,3.6,19.5,13.6,19.5h155.1v-17.6c0-4.9,4-8.8,8.8-8.8h13.6l38.9-107.1c2.1-5.8,7.5-9.5,13.6-9.5h27.5c6,0,11.4,3.7,13.5,9.3l39.1,103.1,1.6,4.2h14.1c4.9,0,8.8,4,8.8,8.8v17.6h95.2c11,0,18-11.9,12.7-21.5l-2.7-4.9-58.3-105.4c-4-7.2-1.2-16.3,6.1-19.9,2-1,4-2.1,5.9-3.2,24.8-15.3,56.5-33.5,73.8-80.9l1-3.2c8.6-23.4,12.5-44.2,11.6-62.3h0ZM367.9,515.5h0c-.4,1.5-2.5,10.8-2.5,10.8-1.9,5.2-4.4,9.2-7.9,12.2-6.4,5.5-16.1,7.8-31.9,7.8h-30.4c-10,0-17.1-10-13.6-19.5l10-27.2c2.1-5.7,7.5-9.5,13.6-9.5h37.6c1,0,2,0,3,0,7.7.3,13.1,2,16.7,4.6,4.3,3,6.1,7.2,6.4,11.8.2,2.8-.2,5.8-1,8.8h0Z" />
      </g>
    </svg>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const account = useAccount();
  const isOrganizer = useOrganizer(account.status === "signedIn");
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // The menu's pattern is 25 KB of HTML, so it's drawn the first time the menu opens.
  const [wasOpened, setWasOpened] = useState(false);

  // Close the menu whenever the route changes.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setIsMenuOpen(false);
  }

  const closeMenu = () => setIsMenuOpen(false);

  // Next leaves the scroll alone when the new page's top is already in view, but the nav can cover it.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const covered = headerRef.current?.querySelector("nav")?.offsetHeight ?? 0;
    if (!window.location.hash && window.scrollY > 0 && window.scrollY <= covered) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const { body } = document;
    const prevOverflow = body.style.overflow;
    body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsMenuOpen(false);
      toggleRef.current?.focus();
    };
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onViewportChange = () => {
      if (desktop.matches) setIsMenuOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onViewportChange);
    return () => {
      body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onViewportChange);
    };
  }, [isMenuOpen]);

  // Tabbing out past the menu closes it rather than leaving it over the page.
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (!isMenuOpen) return;
    const header = e.currentTarget; // React clears currentTarget after dispatch.
    const next = e.relatedTarget;
    if (next instanceof Node) {
      if (!header.contains(next)) closeMenu();
      return;
    }
    // No relatedTarget: focus may have moved into an iframe (activeElement becomes
    // the iframe) or out of the window (activeElement stays inside the header).
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !header.contains(active)) closeMenu();
    });
  };

  return (
    <header ref={headerRef} onBlur={onBlur}>
      <nav className={s.navbar} aria-label="Main">
        <div className={s.navLeft}>
          <Link href="/" className={s.logo} aria-label="RallyKat home" onClick={closeMenu}>
            <Logo />
          </Link>
        </div>
        <ul className={s.navCenter}>
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                className={s.navLink}
                aria-current={isActive(href, pathname) ? "page" : undefined}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className={s.navRight}>
          {isOrganizer && <OrganizerTools pathname={pathname} onNavigate={closeMenu} />}
          <AccountLink account={account} onNavigate={closeMenu} />
          <button
            ref={toggleRef}
            type="button"
            className={s.mobileMenuButton}
            onClick={() => {
              setIsMenuOpen((open) => !open);
              setWasOpened(true);
            }}
            aria-expanded={isMenuOpen}
            aria-controls={menuId}
          >
            {isMenuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </nav>
      <div
        id={menuId}
        className={`${s.mobileMenu} ${isMenuOpen ? s.open : ""}`}
        inert={!isMenuOpen}
      >
        <nav className={s.menuPanel} aria-label="Menu">
          <ul className={s.menuList}>
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className={s.menuLink}
                  aria-current={isActive(href, pathname) ? "page" : undefined}
                  onClick={closeMenu}
                >
                  <Fit wide={20} narrow={20}>{label}</Fit>
                </Link>
              </li>
            ))}
          </ul>
          {wasOpened && <LiquidPattern className={s.menuPattern} seed="loop" width={800} height={600} stripes={11} />}
          <AccountLink account={account} variant="menu" onNavigate={closeMenu} />
        </nav>
      </div>
    </header>
  );
}
