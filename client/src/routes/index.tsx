import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import Header from "@/components/Header";
import RecentRooms from "@/components/RecentRooms";
import InfiniteRoomList from "@/components/InfiniteRoomList";
import SearchRooms from "@/components/SearchRooms";
import ChatView from "@/components/ChatView";
import Trollbox from "@/components/Trollbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Room } from "@/lib/types";
import { UnicornBackground } from "@/components/UnicornBackground";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [openRoom, setOpenRoom] = useState<Room | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleToggleMobileMenu = useCallback(() => {
    setIsMobileMenuOpen((prev) => !prev);
  }, []);

  const handleCloseMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  const handleOpenRoom = useCallback(
    (room: Room) => {
      setOpenRoom(room);
      setIsMobileMenuOpen(false);
    },
    [],
  );

  return (
    <div className="relative flex h-screen bg-background/70">
      <UnicornBackground />
      {/* Main content area (sidebar is provided by root) */}
      <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
        <div className="px-4 pt-4 md:px-8 md:pt-6">
          <Header isMobileMenuOpen={isMobileMenuOpen} onToggleMobileMenu={handleToggleMobileMenu} />
          <div className="mt-4">
            <Link
              to="/grid"
              className="inline-block rounded-md bg-primary px-3 py-1 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Open Grid
            </Link>
          </div>
        </div>
        {isMobileMenuOpen ? (
          <div id="mobile-nav" className="relative z-10 md:hidden">
            <ScrollArea className="max-h-[60vh] border-b bg-background/80 px-4 py-4 shadow-lg backdrop-blur">
              <div className="space-y-6">
                <RecentRooms onOpen={handleOpenRoom} />
                <SearchRooms onOpen={handleOpenRoom} />
                <InfiniteRoomList onOpen={handleOpenRoom} />
              </div>
            </ScrollArea>
          </div>
        ) : null}
        <div className="relative z-10 flex flex-1 overflow-hidden px-4 pb-6 md:px-8">
          <div className="hidden w-full gap-4 md:flex">
            <div className="flex flex-1 flex-col gap-4">
              <div className="rounded-xl border border-white/10 bg-background/80 shadow-lg backdrop-blur">
                <ScrollArea className="max-h-[40vh] p-4">
                  <div className="space-y-6">
                    <RecentRooms onOpen={handleOpenRoom} />
                    <SearchRooms onOpen={handleOpenRoom} />
                    <InfiniteRoomList onOpen={handleOpenRoom} />
                  </div>
                </ScrollArea>
              </div>
              <div className="flex-1 overflow-hidden rounded-xl border border-white/10 bg-background/75 p-4 shadow-lg backdrop-blur">
                <ChatView room={openRoom} />
              </div>
            </div>
            <section className="hidden w-[24rem] flex-col rounded-xl border border-white/10 bg-background/80 shadow-lg backdrop-blur lg:flex">
              <Trollbox />
            </section>
          </div>
          <div
            className="flex flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-background/80 shadow-lg backdrop-blur md:hidden"
            onClick={handleCloseMobileMenu}
          >
            <div className="flex-1 overflow-y-auto p-4">
              <Trollbox />
            </div>
            {openRoom ? (
              <div className="flex-1 overflow-y-auto border-t border-white/10 px-4 pb-4 pt-4">
                <ChatView room={openRoom} />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
