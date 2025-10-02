import { useState } from "react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";
import { IconLayoutGrid, IconHome2, IconBolt, IconMessage } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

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
                icon: (
                  <IconHome2 className="h-5 w-5 shrink-0 text-neutral-700 dark:text-neutral-200" />
                ),
              }}
            />
            <div className="mt-6 mb-1 text-[10px] font-semibold tracking-[0.3em] text-neutral-500 dark:text-neutral-400">
              AGENT GRID
            </div>
            <SidebarLink
              link={{
                label: "Open Grid",
                to: "/grid",
                icon: (
                  <IconLayoutGrid className="h-5 w-5 shrink-0 text-neutral-700 dark:text-neutral-200" />
                ),
              }}
            />
            <SidebarLink
              link={{
                label: "Trollbox",
                to: "/",
                icon: (
                  <IconMessage className="h-5 w-5 shrink-0 text-neutral-700 dark:text-neutral-200" />
                ),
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
