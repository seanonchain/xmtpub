import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import Header from "@/components/Header";
import RecentRooms from "@/components/RecentRooms";
import InfiniteRoomList from "@/components/InfiniteRoomList";
import SearchRooms from "@/components/SearchRooms";
import ChatView from "@/components/ChatView";
import Trollbox from "@/components/Trollbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Room } from "@/lib/types";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [openRoom, setOpenRoom] = useState<Room | null>(null);

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden w-80 flex-col border-r bg-muted/30 md:flex">
          <ScrollArea className="flex-1">
            <div className="space-y-6 p-4">
              <RecentRooms onOpen={setOpenRoom} />
              <SearchRooms onOpen={setOpenRoom} />
              <InfiniteRoomList onOpen={setOpenRoom} />
            </div>
          </ScrollArea>
        </aside>
        <main className="flex-1 overflow-hidden bg-muted/10 p-4">
          <ChatView room={openRoom} />
        </main>
        <section className="hidden w-[24rem] flex-col border-l bg-muted/30 lg:flex">
          <Trollbox />
        </section>
      </div>
    </div>
  );
}

export default Index;
