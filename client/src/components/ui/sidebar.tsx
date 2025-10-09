"use client";

import { cn } from "@/lib/utils";
import React, { cloneElement, isValidElement, useMemo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { IconMenu2, IconX } from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { SidebarProvider, useSidebar } from "./sidebar-context";

type SidebarLinkConfig = {
  label: string;
  to: LinkProps["to"];
  icon: React.JSX.Element | React.ReactNode;
  exact?: boolean;
  prefetch?: boolean;
  isActive?: (location: {
    pathname: string;
    search: string;
    hash: string;
  }) => boolean;
};

export const Sidebar = ({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
};

export const SidebarBody = (props: React.ComponentProps<typeof motion.div>) => {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar {...(props as React.ComponentProps<"div">)} />
    </>
  );
};

export const DesktopSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof motion.div>) => {
  const { open, setOpen, animate } = useSidebar();
  return (
    <>
      <motion.div
        className={cn(
          "h-screen px-4 py-4 hidden md:flex md:flex-col bg-neutral-100/80 dark:bg-neutral-800/80 backdrop-blur w-[300px] shrink-0 border-r border-white/10",
          className
        )}
        animate={{
          width: animate ? (open ? "300px" : "60px") : "300px",
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        {...props}
      >
        {children}
      </motion.div>
    </>
  );
};

export const MobileSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) => {
  const { open, setOpen } = useSidebar();
  return (
    <>
      <div
        className={cn(
          "h-10 px-4 py-4 flex flex-row md:hidden items-center justify-between bg-neutral-100/80 dark:bg-neutral-800/80 w-full",
          className
        )}
        {...props}
      >
        <div className="flex justify-end z-20 w-full">
          <IconMenu2
            className="text-neutral-800 dark:text-neutral-200"
            onClick={() => setOpen(!open)}
          />
        </div>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ x: "-100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0 }}
              transition={{
                duration: 0.3,
                ease: "easeInOut",
              }}
              className={cn(
                "fixed h-full w-full inset-0 bg-white dark:bg-neutral-900 p-10 z-[100] flex flex-col justify-between"
              )}
            >
              <div
                className="absolute right-10 top-10 z-50 text-neutral-800 dark:text-neutral-200"
                onClick={() => setOpen(!open)}
              >
                <IconX />
              </div>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

type SidebarLinkProps = {
  link: SidebarLinkConfig;
  className?: string;
} & Omit<LinkProps, "to" | "className" | "children">;

export const SidebarLink = ({ link, className, ...props }: SidebarLinkProps) => {
  const { open, animate } = useSidebar();
  const location = useRouterState({
    select: (state) => state.location,
  });

  const isActive = useMemo(() => {
    if (typeof link.isActive === "function") {
      return link.isActive(location);
    }

    const pathname = location.pathname ?? "";
    const target = typeof link.to === "string" ? link.to : null;

    if (!target) {
      return false;
    }

    if (link.exact) {
      return pathname === target;
    }

    if (target === "/") {
      return pathname === target;
    }

    const normalized = target.endsWith("/") ? target : `${target}/`;
    return pathname === target || pathname.startsWith(normalized);
  }, [link, location]);

  const icon = useMemo(() => {
    if (!isValidElement(link.icon)) {
      return link.icon;
    }

    return cloneElement(link.icon as React.ReactElement, {
      className: cn(
        "h-5 w-5 shrink-0 transition-colors",
        isActive
          ? "text-neutral-900 dark:text-neutral-100"
          : "text-neutral-700 dark:text-neutral-300",
        (link.icon as React.ReactElement).props.className,
      ),
    });
  }, [link.icon, isActive]);

  const linkClasses = cn(
    "group/sidebar flex items-center justify-start gap-2 rounded-md px-3 py-2 text-sm transition-colors",
    isActive
      ? "bg-neutral-200/80 text-neutral-900 dark:bg-neutral-700/60 dark:text-neutral-50"
      : "text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-200 dark:hover:bg-neutral-800/60",
    className,
  );

  return (
    <Link
      to={link.to}
      className={linkClasses}
      preload={link.prefetch ? "intent" : undefined}
      preloadDelay={link.prefetch ? 0 : undefined}
      {...props}
    >
      {icon}

      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        className={cn(
          "inline-block whitespace-pre !p-0 !m-0 transition duration-150",
          isActive
            ? "text-neutral-900 dark:text-neutral-50"
            : "text-neutral-700 dark:text-neutral-200",
          "group-hover/sidebar:translate-x-1",
        )}
      >
        {link.label}
      </motion.span>
    </Link>
  );
};
