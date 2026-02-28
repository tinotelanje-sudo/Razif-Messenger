import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import Peer from 'simple-peer';
import { 
  MessageCircle, 
  Users, 
  Phone, 
  Video, 
  Settings, 
  Search, 
  Send, 
  Paperclip, 
  MoreVertical, 
  Mic, 
  MicOff,
  VideoOff,
  Image as ImageIcon,
  Globe,
  Bot,
  MapPin,
  Moon,
  Sun,
  X,
  Check,
  CheckCheck,
  PhoneOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';
import { RazifIcon } from './components/RazifIcon';
import { User, Message, Story, CallSession } from './types';
import { translateMessage, askChatbot } from './services/geminiService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [activeChat, setActiveChat] = useState<User | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [callAccepted, setCallAccepted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNearby, setShowNearby] = useState(false);
  const [nearbyUsers, setNearbyUsers] = useState<User[]>([]);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [aiMessages, setAiMessages] = useState<{role: 'user' | 'ai', content: string}[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingMessages, setPendingMessages] = useState<Message[]>([]);
  const [targetLanguage, setTargetLanguage] = useState('English');
  const [showLangSelector, setShowLangSelector] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const myVideo = useRef<HTMLVideoElement>(null);
  const userVideo = useRef<HTMLVideoElement>(null);
  const connectionRef = useRef<Peer.Instance | null>(null);

  // Initialize Socket
  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('receive_message', (msg: Message) => {
      setMessages(prev => [...prev, msg]);
    });

    newSocket.on('user_status', ({ userId, status }) => {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, status } : u));
    });

    newSocket.on('call_incoming', (data: CallSession) => {
      setIncomingCall(data);
    });

    newSocket.on('call_accepted', (signal: any) => {
      setCallAccepted(true);
      connectionRef.current?.signal(signal);
    });

    newSocket.on('webrtc_signal', (data: any) => {
      connectionRef.current?.signal(data.signal);
    });

    newSocket.on('call_ended', () => {
      setCallEnded(true);
      handleEndCall();
    });

    newSocket.on('message_sent', (msg: Message) => {
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'sent' } : m));
      // Remove from pending if it was there
      setPendingMessages(prev => prev.filter(p => p.id !== msg.id));
    });

    return () => {
      newSocket.close();
    };
  }, []);

  // Offline/Online Listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncPendingMessages();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial sync check
    const savedPending = localStorage.getItem('razif_pending_messages');
    if (savedPending) {
      setPendingMessages(JSON.parse(savedPending));
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [socket, currentUser]);

  const syncPendingMessages = () => {
    const savedPending = localStorage.getItem('razif_pending_messages');
    if (savedPending && socket && currentUser) {
      const pending: Message[] = JSON.parse(savedPending);
      pending.forEach(msg => {
        socket.emit('send_message', msg);
      });
      localStorage.removeItem('razif_pending_messages');
      setPendingMessages([]);
    }
  };

  useEffect(() => {
    if (pendingMessages.length > 0) {
      localStorage.setItem('razif_pending_messages', JSON.stringify(pendingMessages));
    }
  }, [pendingMessages]);

  // Fetch initial data
  useEffect(() => {
    fetch('/api/users').then(res => res.json()).then(setUsers);
    fetch('/api/stories').then(res => res.json()).then(setStories);
  }, []);

  // Auto-login/Registration for demo
  useEffect(() => {
    const savedUser = localStorage.getItem('razif_user');
    if (savedUser) {
      const user = JSON.parse(savedUser);
      setCurrentUser(user);
      socket?.emit('join', user.id);
    } else {
      const id = Math.random().toString(36).substr(2, 9);
      const newUser: User = {
        id,
        username: `User_${id.substr(0, 4)}`,
        status: 'online',
        last_seen: new Date().toISOString()
      };
      fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser)
      }).then(() => {
        setCurrentUser(newUser);
        localStorage.setItem('razif_user', JSON.stringify(newUser));
        socket?.emit('join', newUser.id);
      });
    }
  }, [socket]);

  // Fetch messages when chat changes
  useEffect(() => {
    if (currentUser && activeChat) {
      fetch(`/api/messages/${currentUser.id}/${activeChat.id}`)
        .then(res => res.json())
        .then(setMessages);
    }
  }, [activeChat, currentUser]);

  // Scroll to bottom
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newMessage.trim() || !currentUser || !activeChat) return;

    const msg: Message = {
      id: Math.random().toString(36).substr(2, 9),
      sender_id: currentUser.id,
      receiver_id: activeChat.id,
      content: newMessage,
      type: 'text',
      is_encrypted: true,
      created_at: new Date().toISOString(),
      status: (isOnline && socket?.connected) ? 'sent' : 'pending'
    };

    if (isOnline && socket?.connected) {
      socket.emit('send_message', msg);
    } else {
      setPendingMessages(prev => [...prev, msg]);
    }

    setMessages(prev => [...prev, msg]);
    setNewMessage('');
  };

  const handleTranslate = async (msgId: string, text: string) => {
    const translated = await translateMessage(text, targetLanguage);
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, content: translated } : m));
  };

  const handleNearbySearch = () => {
    setShowNearby(true);
    // Simulate finding nearby users via Geolocation
    navigator.geolocation.getCurrentPosition((pos) => {
      setNearbyUsers(users.filter(u => u.id !== currentUser?.id).slice(0, 3));
    });
  };

  const startCall = async (isVideo: boolean = true) => {
    if (!activeChat || !currentUser || !socket) return;

    try {
      const currentStream = await navigator.mediaDevices.getUserMedia({ video: isVideo, audio: true });
      setStream(currentStream);
      setIsCalling(true);
      setCallEnded(false);

      if (myVideo.current) {
        myVideo.current.srcObject = currentStream;
      }

      const peer = new Peer({
        initiator: true,
        trickle: false,
        stream: currentStream,
      });

      peer.on('signal', (data) => {
        socket.emit('call_user', {
          userToCall: activeChat.id,
          signalData: data,
          from: currentUser.id,
          name: currentUser.username,
        });
      });

      peer.on('stream', (remoteStream) => {
        setRemoteStream(remoteStream);
        if (userVideo.current) {
          userVideo.current.srcObject = remoteStream;
        }
      });

      connectionRef.current = peer;
    } catch (err) {
      console.error('Failed to get media stream', err);
      alert('Could not access camera/microphone');
    }
  };

  const answerCall = async () => {
    if (!incomingCall || !currentUser || !socket) return;

    try {
      setCallAccepted(true);
      const currentStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(currentStream);

      if (myVideo.current) {
        myVideo.current.srcObject = currentStream;
      }

      const peer = new Peer({
        initiator: false,
        trickle: false,
        stream: currentStream,
      });

      peer.on('signal', (data) => {
        socket.emit('answer_call', { signal: data, to: incomingCall.from });
      });

      peer.on('stream', (remoteStream) => {
        setRemoteStream(remoteStream);
        if (userVideo.current) {
          userVideo.current.srcObject = remoteStream;
        }
      });

      peer.signal(incomingCall.signal);
      connectionRef.current = peer;
      setIncomingCall(null);
    } catch (err) {
      console.error('Failed to answer call', err);
      alert('Could not access camera/microphone');
    }
  };

  const handleEndCall = () => {
    setCallEnded(true);
    setIsCalling(false);
    setCallAccepted(false);
    setIncomingCall(null);
    
    if (connectionRef.current) {
      connectionRef.current.destroy();
    }
    
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
    
    setStream(null);
    setRemoteStream(null);
    
    if (activeChat && socket && currentUser) {
      socket.emit('end_call', { to: activeChat.id });
    }
  };

  const toggleMute = () => {
    if (stream) {
      stream.getAudioTracks()[0].enabled = !stream.getAudioTracks()[0].enabled;
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (stream) {
      stream.getVideoTracks()[0].enabled = !stream.getVideoTracks()[0].enabled;
      setIsVideoOff(!isVideoOff);
    }
  };

  const handleSendAiMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!aiInput.trim() || isAiLoading) return;

    const userMsg = aiInput;
    setAiInput('');
    setAiMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsAiLoading(true);

    const response = await askChatbot(userMsg);
    setAiMessages(prev => [...prev, { role: 'ai', content: response }]);
    setIsAiLoading(false);
  };

  return (
    <div className={cn(
      "flex h-screen w-full overflow-hidden transition-colors duration-300",
      isDarkMode ? "bg-[#0A0A0A] text-white" : "bg-[#F5F5F5] text-black"
    )}>
      {/* Sidebar */}
      <div className={cn(
        "w-80 flex flex-col border-r",
        isDarkMode ? "border-white/10" : "border-black/5"
      )}>
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <RazifIcon size={36} />
            <h1 className="font-bold text-xl tracking-tight">RAZIF</h1>
            {!isOnline && (
              <span className="text-[10px] bg-red-500/20 text-red-500 px-2 py-0.5 rounded-full font-bold uppercase tracking-widest animate-pulse">
                Offline
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button onClick={() => setIsDarkMode(!isDarkMode)} className="p-2 rounded-full hover:bg-white/10 transition-colors">
              {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button className="p-2 rounded-full hover:bg-white/10 transition-colors">
              <Settings size={20} />
            </button>
          </div>
        </div>

        {/* Stories */}
        <div className="px-4 py-2 flex gap-3 overflow-x-auto no-scrollbar">
          <div className="flex flex-col items-center gap-1 shrink-0 cursor-pointer">
            <div className="w-14 h-14 rounded-full border-2 border-dashed border-blue-500 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-500">
                <X size={20} className="rotate-45" />
              </div>
            </div>
            <span className="text-[10px] uppercase font-bold tracking-widest opacity-50">You</span>
          </div>
          {stories.map(story => (
            <div key={story.id} className="flex flex-col items-center gap-1 shrink-0 cursor-pointer">
              <div className="w-14 h-14 rounded-full border-2 border-blue-500 p-0.5">
                <img src={story.avatar_url || `https://picsum.photos/seed/${story.user_id}/100`} className="w-full h-full rounded-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <span className="text-[10px] uppercase font-bold tracking-widest opacity-50">{story.username}</span>
            </div>
          ))}
        </div>

        {/* Search */}
        <div className="p-4">
          <div className={cn(
            "flex items-center gap-2 px-3 py-2 rounded-xl",
            isDarkMode ? "bg-white/5" : "bg-black/5"
          )}>
            <Search size={18} className="opacity-40" />
            <input 
              type="text" 
              placeholder="Search messages..." 
              className="bg-transparent border-none outline-none w-full text-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-4 py-2 flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest opacity-40">Recent Chats</span>
            <button onClick={handleNearbySearch} className="text-[10px] uppercase font-bold tracking-widest text-blue-500 flex items-center gap-1">
              <MapPin size={10} /> Nearby
            </button>
          </div>
          
          {/* AI Assistant Entry */}
          <div 
            onClick={() => { setActiveChat(null); setIsAiChatOpen(true); }}
            className={cn(
              "px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors",
              isAiChatOpen ? (isDarkMode ? "bg-blue-600/20" : "bg-blue-500/10") : "hover:bg-white/5"
            )}
          >
            <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
              <Bot size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-baseline">
                <h3 className="font-bold text-blue-500">RAZIF AI</h3>
                <span className="text-[10px] text-blue-500 font-bold">SMART</span>
              </div>
              <p className="text-xs opacity-50 truncate">How can I help you today?</p>
            </div>
          </div>

          {users.filter(u => u.id !== currentUser?.id).map(user => (
            <div 
              key={user.id} 
              onClick={() => { setActiveChat(user); setIsAiChatOpen(false); }}
              className={cn(
                "px-4 py-3 flex items-center gap-3 cursor-pointer transition-colors",
                activeChat?.id === user.id ? (isDarkMode ? "bg-white/10" : "bg-black/5") : "hover:bg-white/5"
              )}
            >
              <div className="relative">
                <img src={user.avatar_url || `https://picsum.photos/seed/${user.id}/100`} className="w-12 h-12 rounded-full object-cover" referrerPolicy="no-referrer" />
                {user.status === 'online' && (
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[#0A0A0A] rounded-full" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline">
                  <h3 className="font-semibold truncate">{user.username}</h3>
                  <span className="text-[10px] opacity-40">12:45 PM</span>
                </div>
                <p className="text-xs opacity-50 truncate">Encrypted message...</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative">
        {isAiChatOpen ? (
          <>
            {/* AI Header */}
            <div className={cn(
              "p-4 flex items-center justify-between border-b",
              isDarkMode ? "border-white/10" : "border-black/5"
            )}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white">
                  <Bot size={20} />
                </div>
                <div>
                  <h2 className="font-bold">RAZIF AI Assistant</h2>
                  <span className="text-[10px] text-blue-500 font-bold uppercase tracking-widest">
                    Always Online
                  </span>
                </div>
              </div>
              <button onClick={() => setIsAiChatOpen(false)} className="p-2 rounded-full hover:bg-white/10">
                <X size={20} />
              </button>
            </div>

            {/* AI Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {aiMessages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full opacity-30 text-center max-w-xs mx-auto">
                  <Bot size={48} className="mb-4" />
                  <p className="text-sm font-medium">Hello! I am RAZIF AI. Ask me anything about the app, or just chat with me!</p>
                </div>
              )}
              {aiMessages.map((msg, idx) => (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={idx} 
                  className={cn(
                    "flex flex-col max-w-[80%]",
                    msg.role === 'user' ? "ml-auto items-end" : "mr-auto items-start"
                  )}
                >
                  <div className={cn(
                    "px-4 py-3 rounded-2xl",
                    msg.role === 'user' 
                      ? (isDarkMode ? "bg-blue-600 text-white rounded-tr-none" : "bg-blue-500 text-white rounded-tr-none")
                      : (isDarkMode ? "bg-white/10 text-white rounded-tl-none border border-white/5" : "bg-black/5 text-black rounded-tl-none border border-black/5")
                  )}>
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  </div>
                </motion.div>
              ))}
              {isAiLoading && (
                <div className="flex items-center gap-2 text-blue-500">
                  <Bot size={16} className="animate-bounce" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">Thinking...</span>
                </div>
              )}
              <div ref={scrollRef} />
            </div>

            {/* AI Input Area */}
            <form onSubmit={handleSendAiMessage} className={cn(
              "p-4 border-t",
              isDarkMode ? "border-white/10" : "border-black/5"
            )}>
              <div className={cn(
                "flex items-center gap-3 px-4 py-2 rounded-2xl",
                isDarkMode ? "bg-white/5" : "bg-black/5"
              )}>
                <input 
                  type="text" 
                  placeholder="Ask RAZIF AI..." 
                  className="bg-transparent border-none outline-none flex-1 text-sm py-2"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  disabled={isAiLoading}
                />
                <button 
                  type="submit"
                  disabled={!aiInput.trim() || isAiLoading}
                  className={cn(
                    "p-2 rounded-full transition-all",
                    aiInput.trim() && !isAiLoading ? "bg-blue-600 text-white scale-110" : "opacity-40"
                  )}
                >
                  <Send size={18} />
                </button>
              </div>
            </form>
          </>
        ) : activeChat ? (
          <>
            {/* Chat Header */}
            <div className={cn(
              "p-4 flex items-center justify-between border-bottom",
              isDarkMode ? "border-white/10" : "border-black/5"
            )}>
              <div className="flex items-center gap-3">
                <img src={activeChat.avatar_url || `https://picsum.photos/seed/${activeChat.id}/100`} className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                <div>
                  <h2 className="font-bold">{activeChat.username}</h2>
                  <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-widest">
                    {activeChat.status}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="relative">
                  <button 
                    onClick={() => setShowLangSelector(!showLangSelector)}
                    className="p-2 rounded-full hover:bg-white/10 transition-colors flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest opacity-60 hover:opacity-100"
                  >
                    <Globe size={16} /> {targetLanguage}
                  </button>
                  {showLangSelector && (
                    <div className={cn(
                      "absolute top-full right-0 mt-2 w-32 rounded-xl shadow-xl z-50 border overflow-hidden",
                      isDarkMode ? "bg-[#1A1A1A] border-white/10" : "bg-white border-black/5"
                    )}>
                      {['English', 'Malay', 'Indonesian', 'Japanese', 'Korean', 'Arabic', 'French', 'Spanish'].map(lang => (
                        <button 
                          key={lang}
                          onClick={() => { setTargetLanguage(lang); setShowLangSelector(false); }}
                          className={cn(
                            "w-full px-4 py-2 text-left text-xs hover:bg-blue-600 hover:text-white transition-colors",
                            targetLanguage === lang && "bg-blue-600/20 text-blue-500"
                          )}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button onClick={() => startCall(false)} className="p-2 rounded-full hover:bg-white/10 transition-colors">
                  <Phone size={20} />
                </button>
                <button onClick={() => startCall(true)} className="p-2 rounded-full hover:bg-white/10 transition-colors">
                  <Video size={20} />
                </button>
                <button className="p-2 rounded-full hover:bg-white/10 transition-colors">
                  <MoreVertical size={20} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex justify-center">
                <span className={cn(
                  "px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-widest",
                  isDarkMode ? "bg-white/5 text-white/40" : "bg-black/5 text-black/40"
                )}>
                  End-to-end encrypted
                </span>
              </div>
              {messages.map((msg, idx) => {
                const isMe = msg.sender_id === currentUser?.id;
                return (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={msg.id} 
                    className={cn(
                      "flex flex-col max-w-[70%]",
                      isMe ? "ml-auto items-end" : "mr-auto items-start"
                    )}
                  >
                    <div className={cn(
                      "px-4 py-2 rounded-2xl relative group",
                      isMe 
                        ? (isDarkMode ? "bg-blue-600 text-white rounded-tr-none" : "bg-blue-500 text-white rounded-tr-none")
                        : (isDarkMode ? "bg-white/10 text-white rounded-tl-none" : "bg-black/5 text-black rounded-tl-none")
                    )}>
                      <p className="text-sm">{msg.content}</p>
                      <div className="flex items-center gap-1 mt-1 opacity-50">
                        <span className="text-[9px]">{format(new Date(msg.created_at), 'HH:mm')}</span>
                        {isMe && (
                          msg.status === 'pending' ? (
                            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2, ease: "linear" }}>
                              <Settings size={10} className="opacity-50" />
                            </motion.div>
                          ) : (
                            <CheckCheck size={12} className="text-blue-200" />
                          )
                        )}
                      </div>
                      
                      {/* Quick Actions */}
                      {!isMe && (
                        <div className={cn(
                          "absolute top-0 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1",
                          isMe ? "-left-12" : "-right-12"
                        )}>
                          <button 
                            onClick={() => handleTranslate(msg.id, msg.content)} 
                            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 shadow-lg backdrop-blur-sm"
                            title={`Translate to ${targetLanguage}`}
                          >
                            <Globe size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
              <div ref={scrollRef} />
            </div>

            {/* Input Area */}
            <form onSubmit={handleSendMessage} className={cn(
              "p-4 border-t",
              isDarkMode ? "border-white/10" : "border-black/5"
            )}>
              <div className={cn(
                "flex items-center gap-3 px-4 py-2 rounded-2xl",
                isDarkMode ? "bg-white/5" : "bg-black/5"
              )}>
                <button type="button" className="opacity-40 hover:opacity-100 transition-opacity">
                  <Paperclip size={20} />
                </button>
                <input 
                  type="text" 
                  placeholder="Type a message..." 
                  className="bg-transparent border-none outline-none flex-1 text-sm py-2"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                />
                <button type="button" className="opacity-40 hover:opacity-100 transition-opacity">
                  <Mic size={20} />
                </button>
                <button 
                  type="submit"
                  disabled={!newMessage.trim()}
                  className={cn(
                    "p-2 rounded-full transition-all",
                    newMessage.trim() ? "bg-blue-600 text-white scale-110" : "opacity-40"
                  )}
                >
                  <Send size={18} />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center opacity-20">
            <RazifIcon size={120} />
            <h2 className="mt-6 text-2xl font-black tracking-tighter">RAZIF MESSENGER</h2>
            <p className="text-sm uppercase tracking-[0.3em] font-bold">Secure • Fast • Intelligent</p>
          </div>
        )}

        {/* Nearby Users Modal */}
        <AnimatePresence>
          {showNearby && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className={cn(
                  "w-full max-w-md rounded-3xl p-6",
                  isDarkMode ? "bg-[#1A1A1A]" : "bg-white"
                )}
              >
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <MapPin className="text-blue-500" /> Nearby Users
                  </h2>
                  <button onClick={() => setShowNearby(false)} className="p-2 rounded-full hover:bg-white/10">
                    <X size={20} />
                  </button>
                </div>
                <div className="space-y-4">
                  {nearbyUsers.map(user => (
                    <div key={user.id} className="flex items-center justify-between p-3 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer">
                      <div className="flex items-center gap-3">
                        <img src={`https://picsum.photos/seed/${user.id}/100`} className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
                        <div>
                          <p className="font-bold">{user.username}</p>
                          <p className="text-[10px] opacity-50 uppercase tracking-widest">~150m away</p>
                        </div>
                      </div>
                      <button onClick={() => { setActiveChat(user); setShowNearby(false); }} className="px-4 py-1.5 rounded-full bg-blue-600 text-white text-xs font-bold">
                        Message
                      </button>
                    </div>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Incoming Call Overlay */}
        <AnimatePresence>
          {incomingCall && (
            <motion.div 
              initial={{ y: -100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -100, opacity: 0 }}
              className="absolute top-6 left-1/2 -translate-x-1/2 z-[100] w-80 bg-blue-600 rounded-3xl p-4 shadow-2xl flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 animate-pulse flex items-center justify-center">
                  <Phone size={20} className="text-white" />
                </div>
                <div>
                  <p className="text-white font-bold text-sm">Incoming Call</p>
                  <p className="text-white/70 text-xs">{incomingCall.name}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setIncomingCall(null)} className="p-2 rounded-full bg-red-500 text-white">
                  <X size={18} />
                </button>
                <button onClick={answerCall} className="p-2 rounded-full bg-emerald-500 text-white">
                  <Phone size={18} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Call Overlay */}
        <AnimatePresence>
          {(isCalling || callAccepted) && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[110] bg-black flex flex-col"
            >
              <div className="flex-1 relative flex items-center justify-center">
                {/* Remote Video */}
                {callAccepted && !callEnded ? (
                  <video 
                    playsInline 
                    ref={userVideo} 
                    autoPlay 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-4">
                    <img 
                      src={`https://picsum.photos/seed/${activeChat?.id}/200`} 
                      className="w-32 h-32 rounded-full border-4 border-blue-500 animate-pulse" 
                      referrerPolicy="no-referrer"
                    />
                    <h2 className="text-2xl font-bold">Calling {activeChat?.username}...</h2>
                  </div>
                )}

                {/* Local Video (Picture-in-Picture) */}
                <div className="absolute top-6 right-6 w-32 h-48 rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl bg-zinc-900">
                  <video 
                    playsInline 
                    muted 
                    ref={myVideo} 
                    autoPlay 
                    className="w-full h-full object-cover"
                  />
                  {isVideoOff && (
                    <div className="absolute inset-0 bg-zinc-900 flex items-center justify-center">
                      <VideoOff size={24} className="text-white/40" />
                    </div>
                  )}
                </div>
              </div>

              {/* Call Controls */}
              <div className="p-10 flex items-center justify-center gap-6 bg-gradient-to-t from-black to-transparent">
                <button 
                  onClick={toggleMute}
                  className={cn(
                    "p-4 rounded-full transition-all",
                    isMuted ? "bg-red-500 text-white" : "bg-white/10 text-white hover:bg-white/20"
                  )}
                >
                  {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
                </button>
                <button 
                  onClick={handleEndCall}
                  className="p-6 rounded-full bg-red-600 text-white hover:bg-red-700 transition-all scale-110 shadow-xl shadow-red-600/20"
                >
                  <PhoneOff size={32} />
                </button>
                <button 
                  onClick={toggleVideo}
                  className={cn(
                    "p-4 rounded-full transition-all",
                    isVideoOff ? "bg-red-500 text-white" : "bg-white/10 text-white hover:bg-white/20"
                  )}
                >
                  {isVideoOff ? <VideoOff size={24} /> : <Video size={24} />}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* AI Bot Floating Button */}
      <button 
        onClick={() => {
          setActiveChat(null);
          setIsAiChatOpen(true);
        }}
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-blue-600 shadow-lg shadow-blue-600/40 flex items-center justify-center text-white hover:scale-110 transition-transform active:scale-95 z-50"
      >
        <Bot size={28} />
      </button>
    </div>
  );
}
