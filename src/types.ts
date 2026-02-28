export interface User {
  id: string;
  username: string;
  email?: string;
  phone?: string;
  avatar_url?: string;
  status: 'online' | 'offline' | 'away';
  last_seen: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  type: 'text' | 'image' | 'video' | 'document' | 'voice';
  media_url?: string;
  is_encrypted: boolean;
  created_at: string;
  status?: 'sent' | 'pending' | 'failed';
}

export interface Story {
  id: string;
  user_id: string;
  username: string;
  avatar_url?: string;
  media_url: string;
  caption?: string;
  created_at: string;
  expires_at: string;
}

export interface CallSession {
  from: string;
  name: string;
  signal: any;
}
