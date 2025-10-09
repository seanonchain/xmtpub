import { useState } from "react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";
import { IconLayoutGrid, IconHome2, IconBolt, IconMessage } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import type { LinkProps } from "@tanstack/react-router";

export default function AppSidebar() {
  const [open, setOpen] = useState(false);

  return (
    <Sidebar open={open} setOpen={setOpen} animate={true}>
      <SidebarBody className="justify-between gap-10">
        <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <div className={cn("mt-2 flex flex-col gap-2")}> 
            <SidebarLink
              link={{
                label: "Home",
                to: "/",
                exact: true,
                isActive: (location) => {
                  if (location.pathname !== "/") return false;
                  const searchValue = location.search;
                  if (searchValue && typeof searchValue === "object") {
                    if ("panel" in searchValue) {
                      const panelValue = (searchValue as { panel?: unknown }).panel;
                      return !(typeof panelValue === "string" && panelValue.length > 0);
                    }
                    return true;
                  }
                  const panel = new URLSearchParams(
                    typeof searchValue === "string" ? searchValue : "",
                  ).get("panel");
                  return !panel;
                },
                icon: <IconHome2 className="h-5 w-5 shrink-0" />,
              }}
            />
            <div className="mt-6 mb-1 text-[10px] font-semibold tracking-[0.3em] text-neutral-500 dark:text-neutral-400">
              AGENT GRID
            </div>
            <SidebarLink
              link={{
                label: "Open Grid",
                to: "/grid",
                prefetch: true,
                icon: <IconLayoutGrid className="h-5 w-5 shrink-0" />,
              }}
            />
            <SidebarLink
              link={{
                label: "Trollbox",
                to: { to: "/", search: { panel: "trollbox" } } as LinkProps["to"],
                isActive: (location) => {
                  const searchValue = location.search;
                  if (searchValue && typeof searchValue === "object" && "panel" in searchValue) {
                    const panelValue = (searchValue as { panel?: unknown }).panel;
                    return panelValue === "trollbox";
                  }
                  return (
                    new URLSearchParams(
                      typeof searchValue === "string" ? searchValue : "",
                    ).get("panel") === "trollbox"
                  );
                },
                icon: <IconMessage className="h-5 w-5 shrink-0" />,
              }}
            />
          </div>
        </div>
        <div className="pb-2">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-neutral-500 dark:text-neutral-400">
            <IconBolt className="h-4 w-4" />
            <span>XMTPub</span>
          </div>
        </div>
      </SidebarBody>
    </Sidebar>
  );
}
