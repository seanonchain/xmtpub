export type Room = {
  id: string;
  conversation_id: string;
  name: string | null;
  description: string | null;
  image_url: string | null;
  created_at: string;
  last_message_at: string | null;
};

export type RoomMember = {
  room_id: string;
  inbox_id: string;
  address: string | null;
  basename: string | null;
  ens_name: string | null;
};

export type Message = {
  id: string;
  room_id: string;
  xmtp_message_id: string;
  sender_inbox_id: string;
  sender_address: string | null;
  content_type: string | null;
  content: string | null;
  sent_at: string; // ISO
};

export type TrollboxMessage = {
  id: string;
  sender_address: string;
  basename: string | null;
  ens_name: string | null;
  content: string;
  created_at: string;
};

