import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import Header from "@/components/Header";
import RecentRooms from "@/components/RecentRooms";
import InfiniteRoomList from "@/components/InfiniteRoomList";
import SearchRooms from "@/components/SearchRooms";
import ChatView from "@/components/ChatView";
import Trollbox from "@/components/Trollbox";
import type { Room } from "@/lib/types";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [openRoom, setOpenRoom] = useState<Room | null>(null);

  return (
    <div className="app">
      <Header />
      <div className="layout">
        <aside className="sidebar">
          <div className="scroller">
            <RecentRooms onOpen={setOpenRoom} />
            <SearchRooms onOpen={setOpenRoom} />
            <InfiniteRoomList onOpen={setOpenRoom} />
          </div>
        </aside>
        <main>
          <ChatView roomId={openRoom?.id} />
        </main>
        <section className="rightpanel">
          <Trollbox />
        </section>
      </div>
    </div>
  );
}

export default Index;
