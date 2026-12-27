'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { createClient, type RealtimeChannel, type User } from '@supabase/supabase-js'
import { Capacitor } from '@capacitor/core'
import { registerPushNotifications, unregisterPushNotifications } from '@/lib/push-notifications'
import { ShopCosmeticArt, ShopCosmeticPreview } from '@/components/shop-cosmetic-art'
import { Bell, Check, CircleUserRound, ChevronDown, ChevronRight, Compass, Copy, Crown, Folder, Hash, Home, ImagePlus, LayoutDashboard, Menu, MessageCircle, Palette, Plus, Search, Send, Server, Settings, ShieldCheck, ShoppingBag, Sparkles, Store, Trash2, UserPlus, Users, X } from 'lucide-react'

type RoomMessage = { id: string; room_id: string; sender_id?: string | null; sender_name: string; body: string; channel_id?: string | null; parent_message_id?: string | null; reaction?: string | null; created_at: string }
type NotificationItem = { id: string; actor_id: string | null; kind: string; title: string; body: string; href: string | null; created_at: string; read_at: string | null }
type NotificationPreferences = { room_messages: boolean; private_messages: boolean; friend_requests: boolean; mentions: boolean }
const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = { room_messages: true, private_messages: true, friend_requests: true, mentions: true }
const SAVED_ROOMS_STORAGE_KEY = 'bubble_saved_rooms:v1'
const LEGACY_SAVED_ROOMS_STORAGE_KEY = 'bubble_saved_rooms'
type RoomAttachment = { id: string; message_id: string; room_id: string; storage_path: string; file_name: string; mime_type: string; size_bytes: number }
type Profile = { id: string; username: string; display_name: string; bio: string; avatar_url?: string | null; profile_banner_url?: string | null; profile_primary_color?: string | null; profile_accent_color?: string | null; display_name_font?: string | null; display_name_effect?: string | null; pronouns?: string | null; custom_status?: string | null; status_emoji?: string | null }
type FriendRequest = { id: string; sender_id: string; receiver_id: string; status: string; created_at: string }
type Friendship = { id: string; user_a: string; user_b: string }
type PrivateConversation = { id: string; user_a: string; user_b: string }
type PrivateMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string }
type RoomMember = { user_id: string; display_name: string }
type RoomChannel = { id: string; room_id: string; name: string; slug: string; channel_type: 'text'|'voice'|'stage'; position: number }
type MessageReaction = { id: string; message_id: string; user_id: string; emoji: string; conversation_id?: string }
const CHAT_EMOJIS = ['👍','❤️','😂','😮','😢','🎉','🔥','💜','👏','✨'] as const

const SHOP_CATEGORIES = [
  { id: 'avatar-decorations', label: 'Avatar decorations', subtitle: 'Small details around your avatar', names: ['Moonlit Halo','Prism Orbit','Violet Petals','Stardust Ring','Aurora Crest','Pixel Comet','Crystal Bloom','Solar Flare','Nebula Dust','Frosted Orbit','Rose Quartz','Midnight Crown','Lunar Ribbon','Iris Spark','Cloud Nine','Glitch Halo','Golden Hour','Holo Shards','Dreamcatcher','Eclipse Mark'] },
  { id: 'profile-effects', label: 'Profile effects', subtitle: 'Give your profile a signature atmosphere', names: ['Soft Radiance','Aurora Pulse','Velvet Glow','Electric Drift','Starlight Trail','Neon Ripple','Cosmic Haze','Prism Motion','Blue Ember','Lavender Mist','Solar Dust','Afterglow','Dreamwave','Arctic Shimmer','Violet Current','Pixel Bloom','Moonbeam','Rose Flare','Nightfall','Spectrum Flow'] },
  { id: 'profile-frames', label: 'Profile frames', subtitle: 'Frame your identity with a distinct edge', names: ['Obsidian Edge','Iris Doubleline','Celestial Brass','Frostglass','Prism Cut','Satin Violet','Carbon Weave','Aurora Border','Rose Alloy','Midnight Filigree','Holo Circuit','Silver Thread','Amethyst Arc','Cloudglass','Solar Etch','Oceanic Line','Starlit Corners','Retro Pixel','Lunar Chrome','Velvet Trim'] },
  { id: 'nameplates', label: 'Nameplates', subtitle: 'A custom label treatment for your name', names: ['Night Arcade','Violet Script','Cloud Label','Pixel Tag','Moonstone','Solar Type','Holo Label','Rose Ink','Deep Space','Iris Plate','Frost Type','Golden Signal','Soft Static','Prism Label','Velvet Tag','Orbit Type','Aurora Name','Chrome Mark','Dream Label','After Hours'] },
  { id: 'bundles', label: 'Bundles', subtitle: 'Coordinated profile looks in one selection', names: ['Midnight Bloom Set','Cosmic Voyager Set','Lavender Dream Set','Neon Arcade Set','Aurora Explorer Set','Rose Quartz Set','Frostfire Set','Solar Drift Set','Obsidian Luxe Set','Cloud Nine Set','Prism Party Set','Moonlit Garden Set','Pixel Galaxy Set','Velvet Night Set','Ocean Glow Set','Starlight Atelier Set','Golden Eclipse Set','Iris Spectrum Set','Dreamwave Set','Afterglow Set'] },
] as const
const COSMETIC_DESCRIPTIONS = [
  'A celestial ring with a slow-moving orbit and scattered starlight.',
  'A cool-toned orbital crest with crisp cyan highlights.',
  'Soft layered petals with a luminous rose finish.',
  'A dotted star ring with a polished midnight edge.',
  'A layered crest with mint light and fine orbit lines.',
  'A sharp comet-inspired accent with an electric blue trail.',
  'A faceted bloom with bright crystal-like points.',
  'A warm solar crown with a glowing amber rim.',
  'A deep-space halo with drifting particles.',
  'A frosted circular frame with icy blue details.',
  'A rose-toned ornament with a soft metallic finish.',
  'A dark crown motif with bright angular edges.',
  'A flowing lunar ribbon with a silver-blue shimmer.',
  'A violet star accent with a crisp orbital outline.',
  'A cloud-soft ring with a gentle mint glow.',
  'A pixel-inspired halo with a digital sparkle trail.',
  'A warm gold ring with a bright central flare.',
  'Floating holographic shards with shifting highlights.',
  'A layered dreamcatcher motif with delicate star points.',
  'A dramatic eclipse ring with a dark luminous edge.',
] as const
const SHOP_CATALOG = SHOP_CATEGORIES.flatMap((category) => category.names.map((name, index) => ({
  id: category.id.replace(/s$/, '') + '-' + String(index + 1).padStart(2, '0'),
  category: category.id,
  name,
  description: category.id === 'bundles' ? 'Four coordinated cosmetics: avatar decoration, animated profile effect, profile frame and nameplate.' : category.id === 'profile-effects' ? ['A soft light bloom that breathes around your profile.','Aurora ribbons and orbiting light with a slow pulse.','A velvet haze with drifting particles and glow.','Electric streaks with animated rings and sparks.','A star trail with moving highlights and shimmer.','Neon ripples with a bright expanding orbit.','A layered cosmic haze with floating stardust.','Prismatic ribbons with shifting light trails.','Blue ember particles with a cool luminous core.','A lavender mist with gentle moving rings.','Solar dust with bright drifting sparks.','A warm afterglow with a slow light pulse.','Dreamlike waves with flowing color trails.','Arctic shimmer with crisp icy particles.','Violet current with orbiting rings and light.','Pixel bloom with bright digital particles.','A moonbeam aura with soft drifting light.','Rose flare with a glowing animated orbit.','Nightfall haze with deep moving light trails.','A spectrum flow with layered ribbons and shimmer.'][index] : COSMETIC_DESCRIPTIONS[index],
  symbol: ['✧', '◈', '✦', '◎', '◇', '✺', '✥', '◉'][index % 8],
  bundleItems: category.id === 'bundles' ? ['avatar-decoration','profile-effect','profile-frame','nameplate'].map((prefix) => prefix + '-' + String(index + 1).padStart(2, '0')) : [],
})))

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
  : null
const mergeById = <T extends { id: string; created_at?: string }>(a: T[], b: T[]) => Array.from(new Map([...a, ...b].map((item) => [item.id, item])).values()).sort((left, right) => (left.created_at || '').localeCompare(right.created_at || ''))
const roomCode = () => { const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; const bytes = crypto.getRandomValues(new Uint8Array(6)); return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('') }

export default function Page() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-up')
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [displayName, setDisplayName] = useState(''); const [username, setUsername] = useState(''); const [bio, setBio] = useState(''); const [avatarUrl, setAvatarUrl] = useState(''); const [guestName, setGuestName] = useState(''); const [guestMode, setGuestMode] = useState(false); const [authError, setAuthError] = useState(''); const [signupAwaitingConfirmation, setSignupAwaitingConfirmation] = useState(false); const [busy, setBusy] = useState('')
  const [room, setRoom] = useState(''); const [roomInput, setRoomInput] = useState(''); const [roomOpen, setRoomOpen] = useState(false); const [savedRooms, setSavedRooms] = useState<string[]>([]); const [roomFolders, setRoomFolders] = useState<Record<string,string>>({}); const [roomFolderNames, setRoomFolderNames] = useState<string[]>([]); const [newRoomFolderName, setNewRoomFolderName] = useState(''); const [collapsedRoomFolders, setCollapsedRoomFolders] = useState<string[]>([]); const [roomUnreadCounts, setRoomUnreadCounts] = useState<Record<string, number>>({}); const [roomText, setRoomText] = useState(''); const [mentionQuery, setMentionQuery] = useState<string | null>(null); const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]); const [roomLoading, setRoomLoading] = useState(false); const [hasOlderRoomMessages, setHasOlderRoomMessages] = useState(false); const [loadingOlderRoomMessages, setLoadingOlderRoomMessages] = useState(false); const [roomError, setRoomError] = useState(''); const [copied, setCopied] = useState(false)
  const [profiles, setProfiles] = useState<Profile[]>([]); const [requests, setRequests] = useState<FriendRequest[]>([]); const [friendships, setFriendships] = useState<Friendship[]>([]); const [notifications, setNotifications] = useState<NotificationItem[]>([]); const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES); const [blockedUsers, setBlockedUsers] = useState<string[]>([]); const [search, setSearch] = useState(''); const [socialLoading, setSocialLoading] = useState(false); const [socialError, setSocialError] = useState('')
  const [conversation, setConversation] = useState<PrivateConversation | null>(null); const [conversations, setConversations] = useState<PrivateConversation[]>([]); const [privateMessages, setPrivateMessages] = useState<PrivateMessage[]>([]); const [privateText, setPrivateText] = useState(''); const [hasOlderPrivateMessages, setHasOlderPrivateMessages] = useState(false); const [loadingOlderPrivateMessages, setLoadingOlderPrivateMessages] = useState(false)
  const [activeView, setActiveView] = useState<'servers' | 'chat' | 'inbox' | 'friends' | 'requests' | 'discover' | 'profile' | 'shop' | 'settings'>('servers'); const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]); const [roomChannels, setRoomChannels] = useState<RoomChannel[]>([]); const [activeChannelId, setActiveChannelId] = useState(''); const [roomMemberRoles, setRoomMemberRoles] = useState<Record<string,string>>({}); const [newChannelName, setNewChannelName] = useState(''); const [roomAttachments, setRoomAttachments] = useState<Record<string, RoomAttachment[]>>({})
  const [channelsCollapsed, setChannelsCollapsed] = useState(false); const [onlineRoomUsers, setOnlineRoomUsers] = useState<string[]>([]); const [replyingTo, setReplyingTo] = useState<RoomMessage | null>(null); const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false); const [messageSearchOpen, setMessageSearchOpen] = useState(false); const [messageSearch, setMessageSearch] = useState('')
  const [decoration, setDecoration] = useState('none'); const [profileBannerUrl, setProfileBannerUrl] = useState(''); const [profilePrimaryColor, setProfilePrimaryColor] = useState('#5865f2'); const [profileAccentColor, setProfileAccentColor] = useState('#bca7ff'); const [displayNameFont, setDisplayNameFont] = useState('default'); const [displayNameEffect, setDisplayNameEffect] = useState('none'); const [pronouns, setPronouns] = useState(''); const [customStatus, setCustomStatus] = useState(''); const [statusEmoji, setStatusEmoji] = useState(''); const [profileSaveMessage, setProfileSaveMessage] = useState(''); const [shopCategory, setShopCategory] = useState('avatar-decorations'); const [shopSearch, setShopSearch] = useState(''); const [ownedCosmeticIds, setOwnedCosmeticIds] = useState<string[]>([]); const [equippedCosmetics, setEquippedCosmetics] = useState<Record<string, Record<string, string>>>({}); const [roomReactions, setRoomReactions] = useState<MessageReaction[]>([]); const [privateReactions, setPrivateReactions] = useState<MessageReaction[]>([]); const [emojiPicker, setEmojiPicker] = useState<'room' | 'private' | null>(null); const [reactionTarget, setReactionTarget] = useState<{ messageId: string; kind: 'room' | 'private' } | null>(null); const [deviceMode, setDeviceMode] = useState<'mobile' | 'tablet' | 'desktop'>('desktop')
  const rememberRoom = useCallback((code: string) => {
    let previous: string[] = []
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVED_ROOMS_STORAGE_KEY) || localStorage.getItem(LEGACY_SAVED_ROOMS_STORAGE_KEY) || '[]')
      if (Array.isArray(parsed)) previous = parsed.filter((value): value is string => typeof value === 'string' && /^[A-Z0-9]{6}$/.test(value))
    } catch {}
    const next = [code, ...previous.filter((saved) => saved !== code)].slice(0, 8)
    try { localStorage.setItem(SAVED_ROOMS_STORAGE_KEY, JSON.stringify(next)); localStorage.removeItem(LEGACY_SAVED_ROOMS_STORAGE_KEY) } catch {}
    setSavedRooms(next)
  }, [])



  useEffect(() => {
    try {
      const parsedAssignments = JSON.parse(localStorage.getItem('bubble_room_folders:v1') || '{}')
      const parsedNames = JSON.parse(localStorage.getItem('bubble_room_folder_names:v1') || '[]')
      if (parsedAssignments && typeof parsedAssignments === 'object' && !Array.isArray(parsedAssignments)) {
        const validAssignments = Object.fromEntries(Object.entries(parsedAssignments).filter(([code, folder]) => /^[A-Z0-9]{6}$/.test(code) && typeof folder === 'string' && folder.trim().length > 0)) as Record<string,string>
        setRoomFolders(validAssignments)
      }
      if (Array.isArray(parsedNames)) setRoomFolderNames(Array.from(new Set(parsedNames.filter((name): name is string => typeof name === 'string').map((name) => name.trim()).filter((name) => name.length > 0 && name.length <= 24))).slice(0,12))
    } catch {}
  }, [])

  const createRoomFolder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newRoomFolderName.trim().replace(/\\s+/g, ' ').slice(0,24)
    if (!name || roomFolderNames.some((folder) => folder.toLowerCase() === name.toLowerCase()) || roomFolderNames.length >= 12) return
    const next = [...roomFolderNames, name]
    setRoomFolderNames(next)
    try { localStorage.setItem('bubble_room_folder_names:v1', JSON.stringify(next)) } catch {}
    setNewRoomFolderName('')
  }

  const deleteRoomFolder = (folder: string) => {
    const nextNames = roomFolderNames.filter((name) => name !== folder)
    const nextAssignments = Object.fromEntries(Object.entries(roomFolders).filter(([, assignedFolder]) => assignedFolder !== folder)) as Record<string,string>
    setRoomFolderNames(nextNames)
    setRoomFolders(nextAssignments)
    setCollapsedRoomFolders((previous) => previous.filter((name) => name !== folder))
    try {
      localStorage.setItem('bubble_room_folder_names:v1', JSON.stringify(nextNames))
      localStorage.setItem('bubble_room_folders:v1', JSON.stringify(nextAssignments))
    } catch {}
  }

  const assignRoomFolder = (code: string, folder: string) => {
    setRoomFolders((previous) => {
      const next = { ...previous }
      if (folder) next[code] = folder
      else delete next[code]
      try { localStorage.setItem('bubble_room_folders:v1', JSON.stringify(next)) } catch {}
      return next
    })
  }

  const roomChannel = useRef<RealtimeChannel | null>(null); const privateChannel = useRef<RealtimeChannel | null>(null); const roomTextRef = useRef(''); const roomMessageIdsRef = useRef<Set<string>>(new Set())
  useEffect(() => { roomTextRef.current = roomText }, [roomText])

  useEffect(() => {
    const updateDeviceMode = () => {
      const width = window.innerWidth
      setDeviceMode(width <= 700 ? 'mobile' : width <= 1120 ? 'tablet' : 'desktop')
    }
    const updateViewportHeight = () => {
      const height = window.visualViewport?.height ?? window.innerHeight
      document.documentElement.style.setProperty('--bubble-viewport-height', `${Math.round(height)}px`)
    }
    updateDeviceMode()
    updateViewportHeight()
    window.addEventListener('resize', updateDeviceMode, { passive: true })
    window.addEventListener('resize', updateViewportHeight, { passive: true })
    window.visualViewport?.addEventListener('resize', updateViewportHeight, { passive: true })
    window.visualViewport?.addEventListener('scroll', updateViewportHeight, { passive: true })
    return () => {
      window.removeEventListener('resize', updateDeviceMode)
      window.removeEventListener('resize', updateViewportHeight)
      window.visualViewport?.removeEventListener('resize', updateViewportHeight)
      window.visualViewport?.removeEventListener('scroll', updateViewportHeight)
      document.documentElement.style.removeProperty('--bubble-viewport-height')
    }
  }, [])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_ROOMS_STORAGE_KEY) || localStorage.getItem(LEGACY_SAVED_ROOMS_STORAGE_KEY) || '[]'
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((value): value is string => typeof value === 'string' && /^[A-Z0-9]{6}$/.test(value)).slice(0, 8)
        setSavedRooms(valid)
        localStorage.setItem(SAVED_ROOMS_STORAGE_KEY,JSON.stringify(valid))
        localStorage.removeItem(LEGACY_SAVED_ROOMS_STORAGE_KEY)
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (!supabase || !user || user.is_anonymous) return
    let active=true
    const syncJoinedRooms=async()=>{
      const {data,error}=await supabase.from('room_memberships').select('room_id,joined_at')
        .eq('user_id',user.id).order('joined_at',{ascending:false}).limit(8)
      if(!active||error)return
      setSavedRooms((previous)=>{
        const merged=Array.from(new Set([...(data||[]).map((row)=>row.room_id),...previous])).slice(0,8)
        try { localStorage.setItem(SAVED_ROOMS_STORAGE_KEY,JSON.stringify(merged)); localStorage.removeItem(LEGACY_SAVED_ROOMS_STORAGE_KEY) } catch {}
        return merged
      })
    }
    void syncJoinedRooms()
    const channel=supabase.channel(`joined-rooms:${user.id}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'room_memberships',filter:`user_id=eq.${user.id}`},()=>void syncJoinedRooms())
      .subscribe()
    return ()=>{active=false;void supabase.removeChannel(channel)}
  },[user?.id])

  useEffect(() => {
    if (!supabase || !user || savedRooms.length === 0) { setRoomUnreadCounts({}); return }
    let cancelled = false
    const channels: RealtimeChannel[] = []
    const subscribedRooms = new Set<string>()
    const activeCode = roomOpen && activeView === 'chat' ? room : ''
    const loadUnread = async () => {
      // Local saved-room history can outlive a session; only query rooms this user still belongs to.
      const { data: memberships, error: membershipError } = await supabase.from('room_memberships')
        .select('room_id').eq('user_id',user.id).in('room_id',savedRooms)
      if (cancelled || membershipError) return
      const joinedRooms = (memberships || []).map((membership) => membership.room_id)
      setRoomUnreadCounts((previous) => Object.fromEntries(Object.entries(previous).filter(([code]) => joinedRooms.includes(code))))
      if (joinedRooms.length === 0) return
      const { data: states, error } = await supabase.from('room_read_states')
        .select('room_id,last_read_at').eq('user_id',user.id).in('room_id',joinedRooms)
      if (cancelled || error) return
      const readMap:Record<string,string>={}
      for(const state of states||[])readMap[state.room_id]=state.last_read_at
      const now=new Date().toISOString()
      for(const code of joinedRooms)if(!readMap[code]){
        readMap[code]=now
        await supabase.from('room_read_states').upsert({room_id:code,user_id:user.id,last_read_at:now,updated_at:now},{onConflict:'room_id,user_id'})
      }
      if(activeCode && joinedRooms.includes(activeCode)){
        readMap[activeCode]=now
        await supabase.from('room_read_states').upsert({room_id:activeCode,user_id:user.id,last_read_at:now,updated_at:now},{onConflict:'room_id,user_id'})
        setRoomUnreadCounts((previous)=>({...previous,[activeCode]:0}))
      }
      await Promise.all(joinedRooms.map(async(code)=>{
        if(code===activeCode)return
        const {count,error:countError}=await supabase.from('chat_messages').select('id',{count:'exact',head:true})
          .eq('room_id',code).neq('sender_id',user.id).gt('created_at',readMap[code])
        if(cancelled||countError)return
        setRoomUnreadCounts((previous)=>({...previous,[code]:count||0}))
        if(subscribedRooms.has(code))return
        subscribedRooms.add(code)
        const channel=supabase.channel(`room-unread:${user.id}:${code}`)
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:`room_id=eq.${code}`},()=>{
            if(activeCode===code)return
            setRoomUnreadCounts((previous)=>({...previous,[code]:(previous[code]||0)+1}))
          }).subscribe()
        channels.push(channel)
      }))
    }
    void loadUnread()
    const refresh=window.setInterval(()=>void loadUnread(),30_000)
    return ()=>{
      cancelled=true
      window.clearInterval(refresh)
      channels.forEach((channel)=>supabase.removeChannel(channel))
    }
  },[user?.id,savedRooms,room,roomOpen,activeView])

  useEffect(() => { roomMessageIdsRef.current = new Set(roomMessages.map((message)=>message.id)) }, [roomMessages])

  useEffect(() => {
    if (!supabase || !user || !room || !roomOpen || activeView !== 'chat') return
    const readAt=new Date().toISOString()
    setRoomUnreadCounts((previous)=>({...previous,[room]:0}))
    void supabase.from('room_read_states').upsert({
      room_id:room,user_id:user.id,last_read_at:readAt,updated_at:readAt
    },{onConflict:'room_id,user_id'})
  },[user?.id,room,roomOpen,activeView,roomMessages.length])

  const loadSocial = useCallback(async (current: User) => {
    if (!supabase) return
    if (current.is_anonymous) {
      setProfiles([])
      setRequests([])
      setFriendships([])
      setConversations([])
      setSocialLoading(false)
      setSocialError('')
      return
    }
    setSocialLoading(true); setSocialError('')
    const [me, req, friends, people, recentConversations] = await Promise.all([
      supabase.from('profiles').select('id,username,display_name,bio,avatar_url,profile_banner_url,profile_primary_color,profile_accent_color,display_name_font,display_name_effect,pronouns,custom_status,status_emoji').eq('id', current.id).maybeSingle(),
      supabase.from('friend_requests').select('id,sender_id,receiver_id,status,created_at').or(`sender_id.eq.${current.id},receiver_id.eq.${current.id}`).eq('status', 'pending'),
      supabase.from('friendships').select('id,user_a,user_b').or(`user_a.eq.${current.id},user_b.eq.${current.id}`),
      supabase.from('public_profiles').select('id,username,display_name,bio,avatar_url,profile_banner_url,profile_primary_color,profile_accent_color,display_name_font,display_name_effect,pronouns,custom_status,status_emoji').neq('id', current.id).order('username').limit(200),
      supabase.from('private_conversations').select('id,user_a,user_b').or(`user_a.eq.${current.id},user_b.eq.${current.id}`).order('created_at',{ascending:false}).limit(50),
    ])
    setDisplayName(me.data?.display_name || current.user_metadata?.display_name || '')
    setUsername(me.data?.username || current.user_metadata?.username || '')
    setBio(me.data?.bio || '')
    setPronouns(me.data?.pronouns || ''); setCustomStatus(me.data?.custom_status || ''); setStatusEmoji(me.data?.status_emoji || '')
    setAvatarUrl(me.data?.avatar_url || ''); setProfileBannerUrl(me.data?.profile_banner_url || ''); setProfilePrimaryColor(me.data?.profile_primary_color || '#5865f2'); setProfileAccentColor(me.data?.profile_accent_color || '#bca7ff'); setDisplayNameFont(me.data?.display_name_font || 'default'); setDisplayNameEffect(me.data?.display_name_effect || 'none'); setDecoration(String(current.user_metadata?.profile_decoration || localStorage.getItem('bubble_profile_decoration') || 'none'))
    if (me.error || req.error || friends.error || people.error || recentConversations.error) setSocialError('Could not load your social data. Please retry.')
    setConversations((recentConversations.data||[]) as PrivateConversation[])
    setProfiles((people.data || []) as Profile[]); setRequests((req.data || []) as FriendRequest[]); setFriendships((friends.data || []) as Friendship[]); setSocialLoading(false)
  }, [])

  const loadNotifications = useCallback(async (current: User) => {
    if (!supabase || current.is_anonymous) { setNotifications([]); return }
    const { data, error } = await supabase.from('notifications')
      .select('id,actor_id,kind,title,body,href,created_at,read_at')
      .order('created_at', { ascending: false }).limit(50)
    if (!error) setNotifications((data || []) as NotificationItem[])
  }, [])

  useEffect(() => {
    if (!user || user.is_anonymous || !supabase) { setNotifications([]); setBlockedUsers([]); setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES); return }
    let active = true
    void loadNotifications(user)
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', user.id)
      .then(({ data }) => { if (active) setBlockedUsers((data || []).map((row) => row.blocked_id)) })
    supabase.from('notification_preferences').select('room_messages,private_messages,friend_requests,mentions')
      .eq('user_id',user.id).maybeSingle()
      .then(({data})=>{if(active&&data)setNotificationPreferences({...DEFAULT_NOTIFICATION_PREFERENCES,...data})})
    const channel = supabase.channel(`account-activity:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, (payload) => {
        if (payload.eventType === 'DELETE') setNotifications((prev) => prev.filter((item) => item.id !== (payload.old as NotificationItem).id))
        else setNotifications((prev) => mergeById(prev, [payload.new as NotificationItem]).sort((a,b) => b.created_at.localeCompare(a.created_at)))
      })
      .subscribe()
    return () => { active = false; supabase.removeChannel(channel) }
  }, [user?.id, loadNotifications])

  useEffect(() => {
    if (!user || user.is_anonymous || !supabase || !Capacitor.isNativePlatform()) return
    let disposed = false
    let cleanup: (() => Promise<void>) | undefined
    void registerPushNotifications(supabase, user.id)
      .then((stop) => {
        if (disposed) void stop()
        else cleanup = stop
      })
      .catch((error) => console.warn('Bubble Chat push registration failed:', error))
    return () => {
      disposed = true
      if (cleanup) void cleanup()
    }
  }, [user?.id])

  const markNotificationRead = async (id: string) => {
    if (!supabase) return
    const readAt = new Date().toISOString()
    setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read_at: readAt } : item))
    const { error } = await supabase.from('notifications').update({ read_at: readAt }).eq('id', id)
    if (error) setAuthError('Could not update notification status.')
  }

  const markRoomNotificationsRead = useCallback(async (code: string) => {
    if (!supabase || !user || user.is_anonymous) return
    const href = '/?room=' + code
    const unreadIds = notifications.filter((item) => item.href === href && !item.read_at).map((item) => item.id)
    if (!unreadIds.length) return
    const readAt = new Date().toISOString()
    setNotifications((previous) => previous.map((item) => unreadIds.includes(item.id) ? { ...item, read_at: readAt } : item))
    const { error } = await supabase.from('notifications').update({ read_at: readAt }).eq('href', href).is('read_at', null)
    if (error) {
      setNotifications((previous) => previous.map((item) => unreadIds.includes(item.id) && item.read_at === readAt ? { ...item, read_at: null } : item))
      setAuthError('Could not clear room unread notifications. Please retry.')
    }
  }, [user?.id, notifications])

  useEffect(() => {
    const nextCounts: Record<string, number> = {}
    for (const item of notifications) {
      if (item.read_at || (item.kind !== 'room_message' && item.kind !== 'mention') || !item.href) continue
      const match = item.href.match(/[?&]room=([A-Z0-9]{6})(?:&|$)/i)
      if (match) {
        const code = match[1].toUpperCase()
        nextCounts[code] = (nextCounts[code] || 0) + 1
      }
    }
    setRoomUnreadCounts(nextCounts)
  }, [notifications])

  useEffect(() => {
    if (activeView === 'chat' && room) void markRoomNotificationsRead(room)
  }, [activeView, room, markRoomNotificationsRead])

  const saveNotificationPreference = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!supabase || !user || user.is_anonymous) return
    const previous = notificationPreferences
    const next = { ...previous, [key]: value }
    setNotificationPreferences(next)
    const { error } = await supabase.from('notification_preferences').upsert({
      user_id:user.id, ...next, updated_at:new Date().toISOString()
    },{onConflict:'user_id'})
    if (error) { setNotificationPreferences(previous); setAuthError('Could not save notification preferences.') }
  }

  const openNotification = async (item: NotificationItem) => {
    if (!item.read_at) await markNotificationRead(item.id)
    if (item.href?.includes('view=requests')) setActiveView('requests')
    else if (item.href?.includes('view=friends')) setActiveView('friends')
    else if (item.href?.includes('?room=')) {
      const code = new URL(item.href, window.location.origin).searchParams.get('room')
      if (code) await openSavedRoom(code.toUpperCase())
    } else if (item.href?.includes('?conversation=')) {
      const id = new URL(item.href, window.location.origin).searchParams.get('conversation')
      const found = conversations.find((entry) => entry.id === id)
      if (found) { setConversation(found); setRoomOpen(false); setActiveView('chat') }
    }
  }

  const toggleBlockUser = async (targetId: string) => {
    if (!supabase || !user || user.is_anonymous || !targetId || busy) return
    const currentlyBlocked = blockedUsers.includes(targetId)
    setBusy('block:' + targetId)
    const { error } = await supabase.rpc(currentlyBlocked ? 'unblock_user' : 'block_user', { p_user_id: targetId })
    if (error) setAuthError(error.message || 'Could not update block settings.')
    else {
      setBlockedUsers((prev) => currentlyBlocked ? prev.filter((id) => id !== targetId) : [...prev, targetId])
      if (!currentlyBlocked && otherId === targetId) { setConversation(null); setPrivateMessages([]); setActiveView('inbox') }
      await loadSocial(user)
    }
    setBusy('')
  }

  useEffect(() => {
    if (!room || !user || !supabase) { setOnlineRoomUsers([]); return }
    let active = true
    const refreshPresence = async (writeHeartbeat = true) => {
      if (writeHeartbeat) {
        const lastSeen = new Date().toISOString()
        const { error: heartbeatError } = await supabase.from('room_presence').upsert({
          room_id:room,user_id:user.id,
          display_name:(user.is_anonymous?guestName:displayName).trim().slice(0,80)||'Member',
          last_seen:lastSeen
        },{onConflict:'room_id,user_id'})
        if (heartbeatError || !active) return
        await supabase.rpc('prune_room_presence',{p_room_id:room})
      }
      const cutoff = new Date(Date.now()-90_000).toISOString()
      const { data } = await supabase.from('room_presence')
        .select('user_id').eq('room_id',room).gt('last_seen',cutoff)
      if (active) setOnlineRoomUsers(Array.from(new Set((data||[]).map((entry)=>entry.user_id))))
    }
    void refreshPresence()
    const heartbeat = window.setInterval(()=>void refreshPresence(),30_000)
    const channel = supabase.channel(`room-presence:${room}`)
      // Realtime notifications are read-only; writing here would echo forever.
      .on('postgres_changes',{event:'*',schema:'public',table:'room_presence',filter:`room_id=eq.${room}`},()=>void refreshPresence(false))
      .subscribe()
    return () => {
      active = false
      window.clearInterval(heartbeat)
      void supabase.removeChannel(channel)
      // Do not issue a DELETE after Auth has already signed out.
      void supabase.auth.getSession().then(({data}) => {
        if (data.session?.user.id === user.id) {
          return supabase.from('room_presence').delete().eq('room_id',room).eq('user_id',user.id)
        }
      })
      setOnlineRoomUsers([])
    }
  }, [room, user?.id, guestName, displayName])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search); const requestedRoom = (params.get('room') || '').toUpperCase()
    const savedGuestName = localStorage.getItem('bubble_guest_display_name') || ''
    setGuestName(savedGuestName)
    setRoomInput(requestedRoom)
    if (!supabase) return
    supabase.auth.getSession().then(async ({ data }) => {
      let currentUser = data.session?.user || null
      if (requestedRoom && !currentUser) setRoomError('Enter a guest display name, then continue as guest to join this room.')
      setUser(currentUser); setAuthReady(true)
      if (currentUser && !currentUser.is_anonymous) loadSocial(currentUser)
      if (requestedRoom && currentUser) {
        if (currentUser.is_anonymous && !savedGuestName.trim()) setRoomError('Enter a guest display name to join this room.')
        else {
          const { error } = await supabase.rpc('join_chat_room', { p_room_id: requestedRoom, p_display_name: currentUser.is_anonymous ? savedGuestName.trim() : null })
          if (error) setRoomError(error.message || 'Could not join this room. Check the code and try again.')
          else { setRoom(requestedRoom); setRoomOpen(true); rememberRoom(requestedRoom) }
        }
      }
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { setUser(session?.user || null); setAuthReady(true); if (session?.user) setDecoration(String(session.user.user_metadata?.profile_decoration || localStorage.getItem('bubble_profile_decoration') || 'none')); if (session?.user && !session.user.is_anonymous) loadSocial(session.user) })
    return () => data.subscription.unsubscribe()
  }, [loadSocial, rememberRoom])

  useEffect(() => {
    const metadata = user?.user_metadata || {}
    setProfileBannerUrl(typeof metadata.profile_banner_url === 'string' ? metadata.profile_banner_url : '')
    setProfilePrimaryColor(typeof metadata.profile_primary_color === 'string' ? metadata.profile_primary_color : '#5865f2')
    setProfileAccentColor(typeof metadata.profile_accent_color === 'string' ? metadata.profile_accent_color : '#bca7ff')
    setDisplayNameFont(typeof metadata.display_name_font === 'string' ? metadata.display_name_font : 'default')
    setDisplayNameEffect(typeof metadata.display_name_effect === 'string' ? metadata.display_name_effect : 'none')
  }, [user?.id])

  useEffect(() => {
    if (!supabase || !Capacitor.isNativePlatform()) return
    const handleNativeAuthLink = async (event: Event) => {
      const callbackUrl = (event as CustomEvent<{ url?: string }>).detail?.url
      if (!callbackUrl || !callbackUrl.startsWith('bubblechat://auth/callback')) return
      setBusy('auth-confirmation')
      setAuthError('')
      const callback = new URL(callbackUrl)
      const callbackError = callback.searchParams.get('error_description') || callback.searchParams.get('error')
      if (callbackError) {
        setAuthError('Email confirmation failed. Request a new confirmation email and try again.')
      } else if (callback.searchParams.has('code')) {
        const code = callback.searchParams.get('code')
        const { error } = code
          ? await supabase.auth.exchangeCodeForSession(code)
          : { error: new Error('Missing confirmation code') }
        if (error) setAuthError('Email confirmation could not be completed. Request a new link and try again.')
        else {
          setSignupAwaitingConfirmation(false)
          setAuthReady(true)
          setAuthError('Email confirmed. Your Bubble Chat account is ready.')
        }
      }
      setBusy('')
    }
    window.addEventListener('bubblechat:appUrlOpen', handleNativeAuthLink)
    const pendingUrl = (window as Window & { __BUBBLE_PENDING_AUTH_URL?: string }).__BUBBLE_PENDING_AUTH_URL
    if (pendingUrl) {
      void handleNativeAuthLink(new CustomEvent('bubblechat:appUrlOpen', { detail: { url: pendingUrl } }))
      delete (window as Window & { __BUBBLE_PENDING_AUTH_URL?: string }).__BUBBLE_PENDING_AUTH_URL
    }
    return () => window.removeEventListener('bubblechat:appUrlOpen', handleNativeAuthLink)
  }, [])

  useEffect(() => {
    if (!user || !supabase) { setOwnedCosmeticIds([]); setEquippedCosmetics({}); return }
    let cancelled = false
    const loadCosmetics = async () => {
      const [inventory, equipment] = await Promise.all([
        user.is_anonymous ? Promise.resolve({ data: [], error: null }) : supabase.from('user_cosmetic_inventory').select('cosmetic_id').eq('user_id', user.id),
        supabase.from('user_cosmetic_equipment').select('user_id,slot,cosmetic_id'),
      ])
      if (cancelled) return
      if (!inventory.error) setOwnedCosmeticIds((inventory.data || []).map((row: { cosmetic_id: string }) => row.cosmetic_id))
      if (!equipment.error) {
        const grouped: Record<string, Record<string, string>> = {}
        for (const row of equipment.data || []) { grouped[row.user_id] ||= {}; grouped[row.user_id][row.slot] = row.cosmetic_id }
        setEquippedCosmetics(grouped)
      }
    }
    void loadCosmetics()
    return () => { cancelled = true }
  }, [user])

  useEffect(() => {
    if (!user || user.is_anonymous || !supabase) return
    const channel = supabase.channel(`social:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => loadSocial(user))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => loadSocial(user))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user, loadSocial])

  useEffect(() => {
    if (!room || !user || !supabase) return
    let active = true
    setRoomLoading(true); setRoomError(''); setRoomMessages([]); setHasOlderRoomMessages(false); setRoomReactions([])
    setRoomAttachments({})
    const messagesQuery = supabase.from('chat_messages').select('id,room_id,sender_id,sender_name,body,channel_id,parent_message_id,reaction,created_at') .eq('room_id',room).order('created_at',{ascending:false}).limit(50)
    if (activeChannelId) messagesQuery.eq('channel_id',activeChannelId)
    Promise.all([
      messagesQuery,
      supabase.from('room_memberships').select('user_id,display_name').eq('room_id',room),
      supabase.from('room_channels').select('id,room_id,name,slug,channel_type,position').eq('room_id',room).order('position'),
      supabase.from('room_member_roles').select('user_id,role').eq('room_id',room)
    ]).then(async ([messages,members,channels,roles]) => {
      if (!active) return
      if (messages.error) setRoomError('Could not load room messages.')
      else {
        const rows=((messages.data||[]) as RoomMessage[]).reverse()
        setRoomMessages(rows)
        setHasOlderRoomMessages((messages.data||[]).length===50)
        if(rows.length){
          const [reactions,attachments]=await Promise.all([
            supabase.from('chat_message_reactions').select('id,message_id,user_id,emoji').in('message_id',rows.map((m)=>m.id)),
            supabase.from('chat_message_attachments').select('id,message_id,room_id,storage_path,file_name,mime_type,size_bytes').in('message_id',rows.map((m)=>m.id))
          ])
          if(active){
            setRoomReactions((reactions.data||[]) as MessageReaction[])
            const grouped:Record<string,RoomAttachment[]>={}
            for(const item of (attachments.data||[]) as RoomAttachment[]){grouped[item.message_id]||=[];grouped[item.message_id].push(item)}
            setRoomAttachments(grouped)
          }
        }
      }
      const channelRows=(channels.data||[]) as RoomChannel[]
      setRoomChannels(channelRows)
      const defaultChannel=channelRows.find((item)=>item.slug==='general'&&item.channel_type==='text')
      if(defaultChannel)setActiveChannelId((current)=>current&&channelRows.some((item)=>item.id===current)?current:defaultChannel.id)
      setRoomMembers((members.data||[]) as RoomMember[])
      const roleMap:Record<string,string>={}
      for(const role of roles.data||[])roleMap[role.user_id]=role.role
      setRoomMemberRoles(roleMap)
      setRoomLoading(false)
    })
    let hasConnected = false
    const channel = supabase.channel(`room:${room}`).on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${room}` }, (payload) => { const nextMessage=payload.new as RoomMessage; if(payload.eventType==='INSERT'&&activeChannelId&&nextMessage.channel_id!==activeChannelId)return; setRoomMessages((prev) => payload.eventType === 'DELETE' ? prev.filter((m) => m.id !== (payload.old as RoomMessage).id) : mergeById(prev, [nextMessage])) }).on('postgres_changes',{event:'*',schema:'public',table:'chat_message_reactions'},(payload)=>{const reaction=(payload.eventType==='DELETE'?payload.old:payload.new) as MessageReaction;if(!roomMessageIdsRef.current.has(reaction.message_id))return;setRoomReactions((prev)=>payload.eventType==='DELETE'?prev.filter((r)=>r.id!==reaction.id):mergeById(prev,[reaction]))}).on('postgres_changes',{event:'*',schema:'public',table:'room_memberships',filter:`room_id=eq.${room}`},()=>{supabase.from('room_memberships').select('user_id,display_name').eq('room_id',room).then(({data})=>{if(active)setRoomMembers((data||[]) as RoomMember[])})}).on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_message_attachments',filter:`room_id=eq.${room}`},(payload)=>{const item=payload.new as RoomAttachment;setRoomAttachments((prev)=>({...prev,[item.message_id]:[...(prev[item.message_id]||[]),item]}))}).subscribe((status)=>{if(status==='SUBSCRIBED'){if(hasConnected){let recovery=supabase.from('chat_messages').select('id,room_id,sender_id,sender_name,body,channel_id,parent_message_id,reaction,created_at').eq('room_id',room).order('created_at',{ascending:false}).limit(1000);if(activeChannelId)recovery=recovery.eq('channel_id',activeChannelId);void recovery.then(({data,error})=>{if(active&&!error&&data)setRoomMessages((previous)=>mergeById(previous,(data as RoomMessage[]).reverse()))})}hasConnected=true}})
    roomChannel.current = channel
    return () => { active = false; supabase.removeChannel(channel); roomChannel.current = null }
  }, [room, activeChannelId])

  useEffect(() => {
    if (!conversation || !supabase) return
    let active = true
    setPrivateMessages([]); setHasOlderPrivateMessages(false); setPrivateReactions([])
    supabase.from('private_messages').select('id,conversation_id,sender_id,body,created_at').eq('conversation_id', conversation.id).order('created_at',{ascending:false}).limit(50).then(async ({ data }) => { if (active) {const rows=((data||[]) as PrivateMessage[]).reverse();setPrivateMessages(rows);setHasOlderPrivateMessages((data||[]).length===50);if(rows.length){const {data:reactions}=await supabase.from('private_message_reactions').select('id,message_id,user_id,emoji,conversation_id').eq('conversation_id',conversation.id);if(active)setPrivateReactions((reactions||[]) as MessageReaction[])}} })
    let hasConnected = false
    const channel = supabase.channel(`private:${conversation.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'private_messages', filter: `conversation_id=eq.${conversation.id}` }, (payload) => setPrivateMessages((prev) => mergeById(prev, [payload.new as PrivateMessage]))).on('postgres_changes',{event:'*',schema:'public',table:'private_message_reactions',filter:`conversation_id=eq.${conversation.id}`},(payload)=>setPrivateReactions((prev)=>payload.eventType==='DELETE'?prev.filter((r)=>r.id!==(payload.old as MessageReaction).id):mergeById(prev,[payload.new as MessageReaction]))).subscribe((status)=>{if(status==='SUBSCRIBED'){if(hasConnected){void supabase.from('private_messages').select('id,conversation_id,sender_id,body,created_at').eq('conversation_id',conversation.id).order('created_at',{ascending:false}).limit(1000).then(({data,error})=>{if(active&&!error&&data)setPrivateMessages((previous)=>mergeById(previous,(data as PrivateMessage[]).reverse()))})}hasConnected=true}})
    privateChannel.current = channel
    return () => { active = false; supabase.removeChannel(channel); privateChannel.current = null }
  }, [conversation])

  const loadOlderRoomMessages = async () => {
    if(!supabase||!room||!roomMessages.length||!hasOlderRoomMessages||loadingOlderRoomMessages)return
    setLoadingOlderRoomMessages(true)
    const oldest=roomMessages[0]
    let query=supabase.from('chat_messages').select('id,room_id,sender_id,sender_name,body,channel_id,parent_message_id,reaction,created_at').eq('room_id',room).lt('created_at',oldest.created_at).order('created_at',{ascending:false}).limit(50)
    if(activeChannelId)query=query.eq('channel_id',activeChannelId)
    const {data,error}=await query
    if(error)setRoomError('Could not load older messages. Please retry.')
    else {
      const older=((data||[]) as RoomMessage[]).reverse()
      setRoomMessages((previous)=>mergeById(older,previous))
      setHasOlderRoomMessages((data||[]).length===50)
      if(older.length){
        const [reactions,attachments]=await Promise.all([
          supabase.from('chat_message_reactions').select('id,message_id,user_id,emoji').in('message_id',older.map((message)=>message.id)),
          supabase.from('chat_message_attachments').select('id,message_id,room_id,storage_path,file_name,mime_type,size_bytes').in('message_id',older.map((message)=>message.id))
        ])
        setRoomReactions((previous)=>mergeById(previous,(reactions.data||[]) as MessageReaction[]))
        const grouped:Record<string,RoomAttachment[]>={}
        for(const item of (attachments.data||[]) as RoomAttachment[]){grouped[item.message_id]||=[];grouped[item.message_id].push(item)}
        setRoomAttachments((previous)=>({...previous,...grouped}))
      }
    }
    setLoadingOlderRoomMessages(false)
  }
  const loadOlderPrivateMessages = async () => {
    if(!supabase||!conversation||!privateMessages.length||!hasOlderPrivateMessages||loadingOlderPrivateMessages)return
    setLoadingOlderPrivateMessages(true)
    const oldest=privateMessages[0]
    const {data,error}=await supabase.from('private_messages').select('id,conversation_id,sender_id,body,created_at').eq('conversation_id',conversation.id).lt('created_at',oldest.created_at).order('created_at',{ascending:false}).limit(50)
    if(error)setAuthError('Could not load older private messages. Please retry.')
    else {setPrivateMessages((previous)=>mergeById(((data||[]) as PrivateMessage[]).reverse(),previous));setHasOlderPrivateMessages((data||[]).length===50)}
    setLoadingOlderPrivateMessages(false)
  }

  const friends = useMemo(() => user ? profiles.filter((p) => friendships.some((f) => (f.user_a === user.id && f.user_b === p.id) || (f.user_b === user.id && f.user_a === p.id))) : [], [profiles, friendships, user])
  const toggleReaction = async (messageId: string, emoji: string, kind: 'room' | 'private') => {
    if(!supabase||!user||(kind==='private'&&user.is_anonymous))return
    const current=kind==='room'?roomReactions:privateReactions
    const table=kind==='room'?'chat_message_reactions':'private_message_reactions'
    const existing=current.find((r)=>r.message_id===messageId&&r.user_id===user.id&&r.emoji===emoji)
    if(existing){const {error}=await supabase.from(table).delete().eq('id',existing.id);if(error)setAuthError('Could not remove reaction. Please retry.')}
    else {const payload:Record<string,string>={message_id:messageId,user_id:user.id,emoji};if(kind==='private'&&conversation)payload.conversation_id=conversation.id;const {error}=await supabase.from(table).insert(payload);if(error)setAuthError('Could not add reaction. Please retry.')}
  }
  const appendEmoji = (kind:'room'|'private',emoji:string) => {if(kind==='room')setRoomText((v)=>v+emoji);else setPrivateText((v)=>v+emoji);setEmojiPicker(null)}
  const renderRoomBody = (body: string): ReactNode[] => {
    const names = roomMembers.map((member) => member.display_name).filter(Boolean).sort((a, b) => b.length - a.length)
    const lowerBody = body.toLowerCase()
    const parts: ReactNode[] = []
    let cursor = 0
    let key = 0
    while (cursor < body.length) {
      let bestIndex = -1
      let bestName = ''
      for (const name of names) {
        const index = lowerBody.indexOf('@' + name.toLowerCase(), cursor)
        if (index < 0) continue
        const before = body[index - 1]
        const after = body[index + name.length + 1]
        if ((before && !/\s/.test(before)) || (after && /[\p{L}\p{N}_]/u.test(after))) continue
        if (bestIndex < 0 || index < bestIndex || (index === bestIndex && name.length > bestName.length)) { bestIndex = index; bestName = name }
      }
      if (bestIndex < 0) break
      if (bestIndex > cursor) parts.push(body.slice(cursor, bestIndex))
      const token = body.slice(bestIndex, bestIndex + bestName.length + 1)
      parts.push(<span className="message-mention" key={key++}>{token}</span>)
      cursor = bestIndex + token.length
    }
    if (cursor < body.length) parts.push(body.slice(cursor))
    return parts
  }
  const renderReactions = (messageId:string,kind:'room'|'private') => {
    const source=kind==='room'?roomReactions:privateReactions
    const grouped=Array.from(new Set(source.filter((r)=>r.message_id===messageId).map((r)=>r.emoji)))
    return <div className="message-reactions">{grouped.map((emoji)=>{const matches=source.filter((r)=>r.message_id===messageId&&r.emoji===emoji);return <button key={emoji} className={'reaction-chip '+(matches.some((r)=>r.user_id===user?.id)?'mine':'')} onClick={()=>toggleReaction(messageId,emoji,kind)} aria-label={`${emoji}, ${matches.length} reactions`}>{emoji}<span>{matches.length}</span></button>})}<button className="reaction-add" onClick={()=>{setReactionTarget({messageId,kind});setEmojiPicker(kind)}} aria-label="Add reaction">＋</button></div>
  }
  const renderEmojiPicker = (kind:'room'|'private') => emojiPicker===kind?<div className="emoji-picker" role="group" aria-label={reactionTarget?.kind===kind?'Choose a reaction':'Insert an emoji'}>{CHAT_EMOJIS.map((emoji)=><button type="button" key={emoji} onClick={()=>{if(reactionTarget?.kind===kind){void toggleReaction(reactionTarget.messageId,emoji,kind);setReactionTarget(null);setEmojiPicker(null)}else appendEmoji(kind,emoji)}}>{emoji}</button>)}</div>:null
  const results = useMemo(() => { const q = search.trim().toLowerCase(); return q ? profiles.filter((p) => p.username.toLowerCase().includes(q) || p.display_name.toLowerCase().includes(q)).slice(0, 8) : [] }, [profiles, search])
  const otherId = conversation && user ? (conversation.user_a === user.id ? conversation.user_b : conversation.user_a) : ''
  const other = profiles.find((p) => p.id === otherId)

  const authRedirectUrl = () => Capacitor.isNativePlatform() ? 'bubblechat://auth/callback' : (process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/auth/callback`)
  const authenticate = async () => {
    if (!supabase) return
    setBusy('auth'); setAuthError(''); setSignupAwaitingConfirmation(false)
    const result = authMode === 'sign-up'
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: authRedirectUrl(), data: { display_name: displayName.trim(), username: username.trim().toLowerCase() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (result.error) {
      const message = result.error.message.toLowerCase()
      if (message.includes('over_email_send_rate_limit') || message.includes('security purposes') || message.includes('rate limit')) {
        setSignupAwaitingConfirmation(authMode === 'sign-up')
        setAuthError('Supabase is temporarily limiting confirmation emails. Wait at least 60 seconds, check your inbox and spam folder, then request another email if needed.')
      } else if (message.includes('email_not_confirmed') || message.includes('email not confirmed')) {
        setSignupAwaitingConfirmation(true)
        setAuthError('This account still needs email confirmation. Request a new confirmation email below, then sign in.')
      } else if (message.includes('invalid') || message.includes('credentials')) {
        setAuthError('Invalid email or password.')
      } else if (message.includes('already registered')) {
        setAuthError('This email may already have an account. Try signing in or use Forgot password.')
      } else {
        setAuthError(result.error.message)
      }
    } else if (authMode === 'sign-up' && !result.data.session) {
      setSignupAwaitingConfirmation(true)
      setAuthError('If this email is eligible for a new signup, Supabase will send a confirmation link. Check your inbox and spam folder. If you already have an account, switch to Sign in or use Forgot password.')
    } else {
      setSignupAwaitingConfirmation(false)
    }
    setBusy('')
  }
  const resendSignupConfirmation = async () => {
    if (!supabase || !email.trim()) { setAuthError('Enter the email address you used to sign up.'); return }
    setBusy('resend-confirmation'); setAuthError('')
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirectUrl() } })
    if (error) {
      const message = error.message.toLowerCase()
      setAuthError(message.includes('over_email_send_rate_limit') || message.includes('security purposes') || message.includes('rate limit')
        ? 'Email sending is rate-limited. Wait at least 60 seconds before requesting another confirmation email.'
        : error.message)
    } else {
      setAuthError('If this address has a pending signup, a confirmation email has been requested. Check inbox and spam. If it is already confirmed, switch to Sign in.')
    }
    setBusy('')
  }
  const sendPasswordReset = async () => {
    if (!supabase || !email.trim()) { setAuthError('Enter your email address first.'); return }
    setBusy('reset'); setAuthError('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/update-password` })
    setAuthError(error ? 'Could not send a password reset email. Check the address and retry.' : 'If an account exists for that email, a password reset link has been sent.')
    setBusy('')
  }
  const saveProfile = async () => {
    if (!supabase || !user || user.is_anonymous || busy) return
    const normalizedUsername = username.trim().toLowerCase()
    const normalizedDisplayName = displayName.trim()
    setProfileSaveMessage('')
    if (!/^[a-z0-9_]{3,32}$/.test(normalizedUsername)) {
      setAuthError('Username must be 3–32 characters and use only letters, numbers or underscores.')
      return
    }
    if (!normalizedDisplayName || normalizedDisplayName.length > 80) {
      setAuthError('Display name must contain 1–80 characters.')
      return
    }
    setBusy('profile')
    setAuthError('')
    try {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: user.id, username: normalizedUsername, display_name: normalizedDisplayName,
        bio: bio.trim(), pronouns: pronouns.trim(), custom_status: customStatus.trim(), status_emoji: statusEmoji.trim(), avatar_url: avatarUrl || null, profile_banner_url: profileBannerUrl || null, profile_primary_color: profilePrimaryColor, profile_accent_color: profileAccentColor, display_name_font: displayNameFont, display_name_effect: displayNameEffect,
      })
      if (profileError) setAuthError(profileError.code === '23505' ? 'That username is already taken.' : 'Could not save every profile change. Please retry.')
      else {
        await loadSocial(user)
        setProfileSaveMessage('Profile saved. Your updated look is now visible to other members.')
      }
    } catch {
      setAuthError('A network error interrupted the profile save. Check your connection and retry.')
    } finally {
      setBusy('')
    }
  }
  const uploadProfileBanner = async (file?: File) => {
    if (!supabase || !user || user.is_anonymous || !file || busy) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setAuthError('Choose a PNG, JPG, or WebP banner under 2 MB.')
      return
    }
    setBusy('banner')
    setAuthError('')
    try {
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `${user.id}/banner-${crypto.randomUUID()}.${extension}`
      const { error } = await supabase.storage.from('avatars').upload(path,file,{contentType:file.type,upsert:false})
      if (error) setAuthError('Could not upload your profile banner. Please retry.')
      else {
        const { data } = supabase.storage.from('avatars').getPublicUrl(path)
        setProfileBannerUrl(data.publicUrl)
      }
    } catch {
      setAuthError('A network error interrupted the banner upload. Check your connection and retry.')
    } finally {
      setBusy('')
    }
  }
  const uploadAvatar = async (file?: File) => {
    if (!supabase || !user || user.is_anonymous || !file || busy) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) { setAuthError('Choose a PNG, JPG, or WebP image under 2 MB.'); return }
    setBusy('avatar')
    setAuthError('')
    try {
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `${user.id}/${crypto.randomUUID()}.${extension}`
      const { error } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type, upsert: false })
      if (error) setAuthError('Could not upload your profile photo. Please retry.')
      else {
        const { data } = supabase.storage.from('avatars').getPublicUrl(path)
        setAvatarUrl(data.publicUrl)
        const { error: updateError } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id)
        if (updateError) setAuthError('Photo uploaded, but profile could not be updated. Save your profile to retry.')
      }
    } catch {
      setAuthError('A network error interrupted the photo upload. Check your connection and retry.')
    } finally {
      setBusy('')
    }
  }
  const sendRequest = async (target: Profile) => { if (!supabase || !user || busy) return; setBusy(target.id); setAuthError(''); const { error } = await supabase.from('friend_requests').insert({ sender_id: user.id, receiver_id: target.id, status: 'pending' }); if (error) setAuthError(error.code === '23505' ? 'A request already exists for this person.' : 'Could not send friend request. Please retry.'); await loadSocial(user); setBusy('') }
  const requestAction = async (name: 'accept_friend_request' | 'reject_friend_request' | 'cancel_friend_request', id: string) => { if (!supabase || !user) return; setBusy(id); const { error } = await supabase.rpc(name, { p_request_id: id }); if (error) setAuthError(error.message); else setRequests((previous) => previous.filter((request) => request.id !== id)); await loadSocial(user); if (!error) setRequests((previous) => previous.filter((request) => request.id !== id)); setBusy('') }
  const openPrivate = async (target: Profile) => { if (!supabase) return; setBusy(target.id); const { data, error } = await supabase.rpc('create_private_conversation', { p_other_user_id: target.id }); if (error) setAuthError(error.message); else { const next=data as PrivateConversation;setConversation(next);setConversations((prev)=>[next,...prev.filter((item)=>item.id!==next.id)]);setRoomOpen(false);setActiveView('chat') } setBusy('') }
  const uploadRoomAttachment = async (file?: File) => {
    if (!supabase || !user || !room || !file || busy) return
    const allowed = ['image/jpeg','image/png','image/webp','application/pdf','text/plain']
    if (!allowed.includes(file.type) || file.size < 1 || file.size > 10 * 1024 * 1024) {
      setRoomError('Choose a JPG, PNG, WebP, PDF or text file under 10 MB.')
      return
    }
    setBusy('attachment')
    setRoomError('')
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180) || 'attachment'
    const storagePath = `${room}/${user.id}/${crypto.randomUUID()}-${safeName}`
    const { error: uploadError } = await supabase.storage.from('chat-attachments').upload(storagePath,file,{contentType:file.type,upsert:false})
    if (uploadError) {
      setRoomError('Attachment upload failed. Check room access and try again.')
      setBusy('')
      return
    }
    const { data: message, error: messageError } = await supabase.rpc('send_room_attachment', {
      p_room_id: room,
      p_channel_id: activeChannelId || null,
      p_storage_path: storagePath,
      p_file_name: safeName,
      p_mime_type: file.type,
      p_size_bytes: file.size
    })
    if (messageError || !message) {
      const { error: cleanupError } = await supabase.storage.from('chat-attachments').remove([storagePath])
      setRoomError(messageError?.message || (cleanupError ? 'Attachment could not be linked and temporary storage cleanup failed.' : 'The attachment could not be sent. Please retry.'))
      setBusy('')
      return
    }
    const sentMessage = message as unknown as RoomMessage
    setRoomMessages((previous)=>mergeById(previous,[sentMessage]))
    const { data: metadata } = await supabase.from('chat_message_attachments')
      .select('id,message_id,room_id,storage_path,file_name,mime_type,size_bytes')
      .eq('message_id',sentMessage.id)
      .maybeSingle()
    if (metadata) setRoomAttachments((previous)=>({...previous,[sentMessage.id]:mergeById(previous[sentMessage.id]||[],[metadata as RoomAttachment])}))
    setBusy('')
  }

  const openRoomAttachment = async (attachment: RoomAttachment) => {
    if (!supabase) return
    const { data, error } = await supabase.storage.from('chat-attachments').createSignedUrl(attachment.storage_path,60)
    if (error || !data?.signedUrl) { setRoomError('Could not open this attachment.'); return }
    window.open(data.signedUrl,'_blank','noopener,noreferrer')
  }

  const sendPrivate = async () => {
    const body = privateText.trim()
    if (!supabase || !user || !conversation || !body || busy === 'private-send') return
    setBusy('private-send')
    setAuthError('')
    try {
    const { data: sentMessage, error } = await supabase.from('private_messages')
      .insert({ conversation_id: conversation.id, sender_id: user.id, body })
      .select('id,conversation_id,sender_id,body,created_at').single()
    if (error || !sentMessage) {
      setAuthError(error?.message || 'Could not send private message. Please retry.')
    } else {
      setPrivateMessages((previous) => mergeById(previous, [sentMessage as PrivateMessage]))
      setPrivateText((current) => current === body ? '' : current)
    }
    } catch {
      setAuthError('Could not send private message. Check your connection and retry.')
    } finally {
      setBusy('')
    }
  }
  const collectCosmetic = async (item: typeof SHOP_CATALOG[number]) => {
    if (!supabase || !user || user.is_anonymous || busy || !item) return
    const ids = [item.id, ...item.bundleItems]
    if (ids.every((id) => ownedCosmeticIds.includes(id))) return
    setBusy('collect-' + item.id); setAuthError('')
    try {
    const { error } = await supabase.from('user_cosmetic_inventory').insert(ids.filter((id) => !ownedCosmeticIds.includes(id)).map((cosmetic_id) => ({ user_id: user.id, cosmetic_id })))
    if (error) setAuthError(error.message.includes('row-level security') ? 'This item is not available to collect on this account.' : 'Could not add this cosmetic to your collection.')
    else setOwnedCosmeticIds((current) => [...new Set([...current, ...ids])])
    } catch {
      setAuthError('Could not collect this item. Check your connection and retry.')
    } finally {
    setBusy('')
    }
  }
  const equipCosmetic = async (item: typeof SHOP_CATALOG[number]) => {
    if (!supabase || !user || user.is_anonymous || busy || item.category === 'bundles' || !ownedCosmeticIds.includes(item.id)) return
    setBusy('equip-' + item.id); setAuthError('')
    try {
    const { error } = await supabase.from('user_cosmetic_equipment').upsert({ user_id: user.id, slot: item.category, cosmetic_id: item.id, equipped_at: new Date().toISOString() }, { onConflict: 'user_id,slot' })
    if (error) setAuthError('Could not equip this cosmetic. Check that it is in your collection.')
    else setEquippedCosmetics((current) => ({ ...current, [user.id]: { ...(current[user.id] || {}), [item.category]: item.id } }))
    } catch {
      setAuthError('Could not equip this item. Check your connection and retry.')
    } finally {
    setBusy('')
    }
  }
  const unequipCosmetic = async (slot: string) => {
    if (!supabase || !user || user.is_anonymous || busy) return
    setBusy('unequip-' + slot)
    try {
    const { error } = await supabase.from('user_cosmetic_equipment').delete().eq('user_id', user.id).eq('slot', slot)
    if (error) setAuthError('Could not remove this equipped cosmetic.')
    else setEquippedCosmetics((current) => { const next = { ...(current[user.id] || {}) }; delete next[slot]; return { ...current, [user.id]: next } })
    } catch {
      setAuthError('Could not remove this item. Check your connection and retry.')
    } finally {
    setBusy('')
    }
  }
  const selectedCosmetic = SHOP_CATALOG.find((item) => item.id === decoration)

  const signOut = async () => { if (supabase && user && !user.is_anonymous) await unregisterPushNotifications(supabase, user.id); await supabase?.auth.signOut(); setUser(null); setConversation(null); setConversations([]); setRoomOpen(false); setRoom(''); setRoomMessages([]); setPrivateMessages([]); setActiveView('servers') }
  const guestAuthMessage = (message: string) => {
    const normalized = message.toLowerCase()
    if (normalized.includes('anonymous') && (normalized.includes('disabled') || normalized.includes('not enabled'))) {
      return 'Guest sign-in is turned off in Supabase. Enable Authentication → Sign-in providers → Anonymous sign-ins for this project.'
    }
    if (normalized.includes('captcha')) return 'Guest sign-in was blocked by CAPTCHA protection. Check the Supabase CAPTCHA settings and try again.'
    if (normalized.includes('rate limit') || normalized.includes('too many')) return 'Too many guest sign-in attempts. Wait a few minutes, then retry.'
    return message || 'Guest sign-in failed. Please retry or use an account.'
  }

  const startGuestSession = async () => {
    if (!supabase || busy) return
    const name = guestName.trim().replace(/\\s+/g, ' ').slice(0, 24)
    if (!name) { setAuthError('Choose a guest display name first.'); return }
    setBusy('guest')
    setAuthError('')
    try {
      const { data: current } = await supabase.auth.getSession()
      let session = current.session
      if (!session) {
        const result = await supabase.auth.signInAnonymously()
        if (result.error) {
          setAuthError(guestAuthMessage(result.error.message))
          return
        }
        session = result.data.session
      }
      if (!session) {
        setAuthError('Supabase did not return a guest session. Check Anonymous sign-ins and retry.')
        return
      }
      localStorage.setItem('bubble_guest_display_name', name)
      setGuestName(name)
      setUser(session.user)
      setAuthReady(true)
      const requestedRoom = (new URLSearchParams(window.location.search).get('room') || '').toUpperCase()
      if (requestedRoom) {
        const { error } = await supabase.rpc('join_chat_room', { p_room_id: requestedRoom, p_display_name: session.user.is_anonymous ? name : null })
        if (error) setRoomError(error.message || 'Could not join this room. Check the code and retry.')
        else {
          setRoom(requestedRoom)
          setRoomOpen(true)
          setActiveView('chat')
          rememberRoom(requestedRoom)
        }
      }
    } catch (error) {
      setAuthError(error instanceof Error ? guestAuthMessage(error.message) : 'Guest sign-in failed. Please retry.')
    } finally {
      setBusy('')
    }
  }

  const ensureRoomSession = async () => {
    if (!supabase) return false
    const name = (guestName.trim() || localStorage.getItem('bubble_guest_display_name') || '').replace(/\\s+/g, ' ').slice(0, 24)
    const { data, error } = await supabase.auth.getSession()
    if (error) { setRoomError(error.message); return false }
    if (data.session) {
      if (data.session.user.is_anonymous && !name) { setRoomError('Choose a guest display name before joining a room.'); return false }
      if (data.session.user.is_anonymous) localStorage.setItem('bubble_guest_display_name', name)
      setUser(data.session.user)
      return true
    }
    if (!name) { setGuestMode(true); setAuthError('Choose a guest display name to continue.'); return false }
    const guest = await supabase.auth.signInAnonymously()
    if (guest.error || !guest.data.session) {
      const message = guestAuthMessage(guest.error?.message || 'Supabase did not return a guest session.')
      setRoomError(message)
      setAuthError(message)
      setGuestMode(true)
      return false
    }
    localStorage.setItem('bubble_guest_display_name', name)
    setUser(guest.data.session.user)
    setAuthReady(true)
    return true
  }
  const openSavedRoom = async (code: string) => {
    if (!supabase || roomLoading) return
    setRoomLoading(true); setRoomError('')
    const { data: sessionData } = await supabase.auth.getSession()
    const guestDisplayName = guestName.trim() || localStorage.getItem('bubble_guest_display_name') || ''
    if (sessionData.session?.user.is_anonymous && !guestDisplayName) { setRoomError('Set a guest name before reopening this room.'); setRoomLoading(false); return }
    const { data, error } = await supabase.rpc('join_chat_room', { p_room_id: code, p_display_name: sessionData.session?.user.is_anonymous ? guestDisplayName : null })
    if (error || data !== code) setRoomError('That room code is unavailable or too many join attempts were made. Wait a minute and retry.')
    else {
      setRoom(code); setRoomInput(code); setRoomOpen(true); setActiveView('chat'); setMobileSidebarOpen(false)
      window.history.replaceState({}, '', `?room=${code}`)
      rememberRoom(code)
    }
    setRoomLoading(false)
  }

  const createRoomChannel = async () => {
    if (!supabase || !room || !newChannelName.trim() || busy) return
    setBusy('create-channel')
    const { data, error } = await supabase.rpc('create_room_channel', { p_room_id: room, p_name: newChannelName.trim(), p_channel_type: 'text' })
    if (error) setRoomError(error.message || 'Only room moderators can create channels.')
    else {
      const channel = data as RoomChannel
      setRoomChannels((prev)=>[...prev,channel].sort((a,b)=>a.position-b.position))
      setActiveChannelId(channel.id)
      setNewChannelName('')
    }
    setBusy('')
  }

  const setRoomRole = async (targetId: string, currentRole: string) => {
    if (!supabase || !room || !user || roomMemberRoles[user.id] !== 'owner') return
    const nextRole = currentRole === 'moderator' ? 'member' : 'moderator'
    const { error } = await supabase.rpc('set_room_member_role', { p_room_id: room, p_user_id: targetId, p_role: nextRole })
    if (error) setRoomError(error.message || 'Could not update room role.')
    else setRoomMemberRoles((prev)=>({...prev,[targetId]:nextRole}))
  }

  const createRoom = async () => {
    if (!supabase || roomLoading) return
    setRoomLoading(true); setRoomError('')
    if (!(await ensureRoomSession())) { setRoomLoading(false); return }
    const next = roomCode()
    const { data: sessionData } = await supabase.auth.getSession()
    const { error } = await supabase.rpc('create_chat_room', { p_room_id: next, p_display_name: sessionData.session?.user.is_anonymous ? guestName.trim() : null })
    if (error) setRoomError(error.message || 'Could not create a room. Please retry.')
    else { setRoom(next); setRoomInput(next); setRoomOpen(true); rememberRoom(next); window.history.replaceState({}, '', `?room=${next}`) }
    setRoomLoading(false)
  }
  const joinRoom = async () => {
    const next = roomInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!supabase || !/^[A-Z0-9]{6}$/.test(next) || roomLoading) { setRoomError('Enter a valid six-character room code.'); return }
    setRoomLoading(true); setRoomError('')
    if (!(await ensureRoomSession())) { setRoomLoading(false); return }
    const { data: sessionData } = await supabase.auth.getSession()
    const { data, error } = await supabase.rpc('join_chat_room', { p_room_id: next, p_display_name: sessionData.session?.user.is_anonymous ? guestName.trim() : null })
    if (error || data !== next) setRoomError('That room code is unavailable or too many join attempts were made. Wait a minute and retry.')
    else { setRoom(next); setRoomOpen(true); rememberRoom(next); window.history.replaceState({}, '', `?room=${next}`) }
    setRoomLoading(false)
  }

  return (
    <main className="discord-shell" data-device={deviceMode}>
      <aside className="server-rail" aria-label="Server navigation">
        <button className={'rail-button rail-home '+(activeView==='servers'?'is-active':'')} title="Server home" onClick={() => setActiveView('servers')}><LayoutDashboard size={21}/></button>
        <span className="rail-separator" />
        {savedRooms.map((savedRoom)=><button key={savedRoom} className={'rail-button server-rail-item '+(room===savedRoom&&activeView==='chat'?'is-active':'')} title={'Open room '+savedRoom} onClick={()=>openSavedRoom(savedRoom)}><span>{savedRoom.slice(0,2)}</span>{(roomUnreadCounts[savedRoom]||0)>0&&<small className="rail-unread-count">{roomUnreadCounts[savedRoom]>99?'99+':roomUnreadCounts[savedRoom]}</small>}</button>)}
        <button className="rail-button rail-add" title="Create a server" onClick={createRoom}><Plus size={23}/></button>
        <span className="rail-separator" />
        <button className={'rail-button '+(activeView==='friends'?'is-active':'')} title="Friends" onClick={() => setActiveView('friends')}><Users size={21}/></button>
        <button className={'rail-button '+(activeView==='shop'?'is-active':'')} title="Shop" onClick={() => setActiveView('shop')}><Store size={20}/></button>
        <div className="rail-spacer"/>
        <button className={'rail-button '+(activeView==='settings'?'is-active':'')} title="Settings" onClick={() => setActiveView('settings')}><Settings size={20}/></button>
      </aside>

      <aside id="mobile-community-sidebar" aria-label="Community navigation" className={'workspace-sidebar '+(mobileSidebarOpen?'mobile-sidebar-open':'')}>
        <button className="workspace-switcher" onClick={() => {setActiveView('servers');setMobileSidebarOpen(false)}}><span className="workspace-glyph"><Server size={20}/></span><span><strong>Servers</strong><small>Your communities</small></span><ChevronDown size={16}/></button><button className="drawer-close" aria-label="Close navigation" onClick={()=>setMobileSidebarOpen(false)}><X size={17}/> Close menu</button>
        <div className="sidebar-search"><Search size={15}/><input aria-label="Search people" placeholder="Search people" value={search} onChange={(e) => {setSearch(e.target.value);setActiveView('discover')}}/></div>
        <div className="sidebar-section">
          <p className="sidebar-heading">Explore</p>
          <button className={'sidebar-link '+(activeView==='servers'?'selected':'')} onClick={() => {setActiveView('servers');setMobileSidebarOpen(false)}}><Server size={18}/> Server home</button>
          <button className={'sidebar-link '+(activeView==='chat'?'selected':'')} onClick={() => {setActiveView('chat');setMobileSidebarOpen(false)}}><MessageCircle size={18}/> Messages</button>
          <button className={'sidebar-link '+(activeView==='friends'?'selected':'')} onClick={() => {setActiveView('friends');setMobileSidebarOpen(false)}}><Users size={18}/> Friends <span className="sidebar-count">{friends.length}</span></button>
          <button className={'sidebar-link '+(activeView==='inbox'?'selected':'')} onClick={() => {setActiveView('inbox');setMobileSidebarOpen(false)}}><Bell size={18}/> Inbox {(requests.some((r)=>r.receiver_id===user?.id)||conversations.length>0)&&<span className="request-dot"/>}</button>
          <button className={'sidebar-link '+(activeView==='requests'?'selected':'')} onClick={() => {setActiveView('requests');setMobileSidebarOpen(false)}}><UserPlus size={18}/> Requests {requests.some((r)=>r.receiver_id===user?.id)&&<span className="request-dot"/>}</button>
          <button className={'sidebar-link '+(activeView==='discover'?'selected':'')} onClick={() => {setActiveView('discover');setMobileSidebarOpen(false)}}><Compass size={18}/> Discover</button>
        </div>
        <div className="sidebar-section room-section">
          <div className="sidebar-heading-row"><p className="sidebar-heading">Server channels</p><button aria-label="Create a server" onClick={createRoom}><Plus size={16}/></button></div>
          {savedRooms.length>0&&<div className="saved-room-list" aria-label="Your saved communities">
            <div className="saved-room-folder"><div className="saved-room-folder-heading"><Folder size={14}/> Unfiled</div>{savedRooms.filter((savedRoom)=>!roomFolders[savedRoom]||!roomFolderNames.includes(roomFolders[savedRoom])).map((savedRoom)=><div className="saved-room-entry" key={savedRoom}><button className={'sidebar-link '+(room===savedRoom&&activeView==='chat'?'selected':'')} onClick={()=>openSavedRoom(savedRoom)}><Hash size={16}/> {savedRoom} {(roomUnreadCounts[savedRoom]||0)>0&&<span className="room-unread-badge">{roomUnreadCounts[savedRoom]>99?'99+':roomUnreadCounts[savedRoom]}</span>}<span className="channel-topic-hint">{room===savedRoom?'Current':'Open'}</span></button><select aria-label={'Move '+savedRoom+' to folder'} value={roomFolders[savedRoom]||''} onChange={(event)=>assignRoomFolder(savedRoom,event.target.value)}><option value="">Unfiled</option>{roomFolderNames.map((folder)=><option key={folder} value={folder}>{folder}</option>)}</select></div>)}</div>
            {roomFolderNames.map((folder)=><div className="saved-room-folder" key={folder}><div className="saved-room-folder-title"><button type="button" className="saved-room-folder-heading saved-room-folder-toggle" aria-expanded={!collapsedRoomFolders.includes(folder)} onClick={()=>setCollapsedRoomFolders((previous)=>previous.includes(folder)?previous.filter((item)=>item!==folder):[...previous,folder])}><Folder size={14}/>{folder}<span>{savedRooms.filter((savedRoom)=>roomFolders[savedRoom]===folder).length}</span><ChevronDown className={collapsedRoomFolders.includes(folder)?'is-collapsed':''} size={13}/></button><button type="button" className="saved-room-folder-delete" title={'Delete '+folder+' folder'} aria-label={'Delete '+folder+' folder'} onClick={()=>deleteRoomFolder(folder)}><Trash2 size={12}/></button></div>{!collapsedRoomFolders.includes(folder)&&savedRooms.filter((savedRoom)=>roomFolders[savedRoom]===folder).map((savedRoom)=><div className="saved-room-entry" key={savedRoom}><button className={'sidebar-link '+(room===savedRoom&&activeView==='chat'?'selected':'')} onClick={()=>openSavedRoom(savedRoom)}><Hash size={16}/> {savedRoom} {(roomUnreadCounts[savedRoom]||0)>0&&<span className="room-unread-badge">{roomUnreadCounts[savedRoom]>99?'99+':roomUnreadCounts[savedRoom]}</span>}<span className="channel-topic-hint">{room===savedRoom?'Current':'Open'}</span></button><select aria-label={'Move '+savedRoom+' to folder'} value={roomFolders[savedRoom]||''} onChange={(event)=>assignRoomFolder(savedRoom,event.target.value)}><option value="">Unfiled</option>{roomFolderNames.map((folder)=><option key={folder} value={folder}>{folder}</option>)}</select></div>)}</div>)}
          </div>}
          <form className="room-folder-create" onSubmit={createRoomFolder}><input aria-label="New folder name" placeholder="New folder…" maxLength={24} value={newRoomFolderName} onChange={(event)=>setNewRoomFolderName(event.target.value)}/><button type="submit" disabled={!newRoomFolderName.trim()||roomFolderNames.length>=12} aria-label="Create folder"><Plus size={14}/></button></form>
          {roomOpen&&room?<><button className={'sidebar-link '+(activeView==='servers'?'selected':'')} onClick={()=>{setActiveView('servers');setMobileSidebarOpen(false)}}><Server size={17}/> {room}</button><button className="channel-category-toggle" aria-expanded={!channelsCollapsed} onClick={()=>setChannelsCollapsed((collapsed)=>!collapsed)}><ChevronDown className={channelsCollapsed?'is-collapsed':''} size={14}/> TEXT CHANNELS</button>{!channelsCollapsed&&<>{roomChannels.filter((channel)=>channel.channel_type==='text').map((channel)=><button key={channel.id} className={'sidebar-link '+(activeView==='chat'&&activeChannelId===channel.id?'selected':'')} onClick={()=>{setConversation(null);setActiveChannelId(channel.id);setActiveView('chat');setMobileSidebarOpen(false)}}><Hash size={17}/> {channel.name}</button>)}{roomChannels.filter((channel)=>channel.channel_type!=='text').map((channel)=><button key={channel.id} className="sidebar-link disabled-channel" disabled title="Voice and stage channels need live media infrastructure"><span className="voice-channel-mark">◖</span> {channel.name} <span className="coming-soon-label">Soon</span></button>)}{roomMemberRoles[user?.id||'']==='owner'||roomMemberRoles[user?.id||'']==='moderator'?<form className="channel-create-form" onSubmit={(e)=>{e.preventDefault();void createRoomChannel()}}><input aria-label="New text channel name" value={newChannelName} maxLength={40} onChange={(e)=>setNewChannelName(e.target.value)} placeholder="New text channel"/><button type="submit" disabled={!newChannelName.trim()||busy==='create-channel'} aria-label="Create text channel"><Plus size={15}/></button></form>:null}</>}</>:<p className="sidebar-empty">Create or join a server to see its channels.</p>}
          <button className="sidebar-create" onClick={createRoom}><Plus size={16}/> Create a room</button>
          <div className="sidebar-join"><input value={roomInput} onChange={(e)=>setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))} maxLength={6} placeholder="Room code" aria-label="Room code"/><button onClick={joinRoom}>Join</button></div>
          {user?.is_anonymous&&<label className="guest-name-label">Guest name<input value={guestName} maxLength={24} onChange={(e)=>{setGuestName(e.target.value.slice(0,24));localStorage.setItem('bubble_guest_display_name',e.target.value.slice(0,24))}} placeholder="Your chat name"/></label>}
          {roomError&&<p className="sidebar-error" role="alert">{roomError}</p>}
        </div>
        <div className="sidebar-section dm-section">
          <div className="sidebar-heading-row"><p className="sidebar-heading">Direct messages</p><button aria-label="Find friends" onClick={()=>{setActiveView('discover');setMobileSidebarOpen(false)}}><Plus size={16}/></button></div>
          {conversations.map((item)=>{const id=item.user_a===user?.id?item.user_b:item.user_a;const p=profiles.find((person)=>person.id===id);return <button key={item.id} className="dm-link" onClick={()=>{setConversation(item);setRoomOpen(false);setActiveView('chat');setMobileSidebarOpen(false)}}><span className="avatar-small">{p?.avatar_url?<img src={p.avatar_url} alt=""/>:(p?.display_name||'F').slice(0,1).toUpperCase()}</span><span className="dm-name">{p?.display_name||'Conversation'}</span></button>})}
          {conversations.length===0&&<p className="sidebar-empty">Your private conversations will appear here.</p>}
        </div>
        <div className="account-strip">
          <div className="avatar-small account-avatar">{avatarUrl&&!user?.is_anonymous?<img src={avatarUrl} alt=""/>:(displayName||guestName||'B').slice(0,1).toUpperCase()}</div>
          <div className="account-copy"><strong>{user?.is_anonymous?guestName||'Guest':displayName||user?.email||'Not signed in'}</strong><small>{user?.is_anonymous?'Guest session':user?'@'+(username||'member'):'Sign in to continue'}</small></div>
          <button className="account-settings" title="Profile settings" onClick={()=>{setActiveView('profile');setMobileSidebarOpen(false)}}><Settings size={18}/></button>
        </div>
      </aside>

      {mobileSidebarOpen&&<button type="button" className="mobile-drawer-backdrop" aria-label="Close navigation menu" onClick={()=>setMobileSidebarOpen(false)}/>}
      <section className="workspace-main">
        <header className="workspace-header">
          <div className="header-title">
            <button className="header-icon mobile-menu-toggle" aria-label={mobileSidebarOpen?'Close navigation':'Open navigation'} aria-controls="mobile-community-sidebar" aria-expanded={mobileSidebarOpen} onClick={()=>setMobileSidebarOpen((open)=>!open)}><Menu size={19}/></button>
            {activeView==='servers'&&<><Server size={20}/><strong>Servers</strong></>}
            {activeView==='chat'&&<><Hash size={20}/><strong>{roomOpen&&room?'# '+(roomChannels.find((channel)=>channel.id===activeChannelId)?.name||'general'):other?.display_name||'Messages'}</strong></>}
            {activeView==='inbox'&&<><Bell size={20}/><strong>Inbox</strong></>}
          {activeView==='friends'&&<><Users size={20}/><strong>Friends</strong></>}
            {activeView==='requests'&&<><Bell size={20}/><strong>Friend requests</strong></>}
            {activeView==='discover'&&<><Compass size={20}/><strong>Discover people</strong></>}
            {activeView==='profile'&&<><CircleUserRound size={20}/><strong>Profile</strong></>}
            {activeView==='shop'&&<><Store size={20}/><strong>Shop</strong></>}
            {activeView==='settings'&&<><Settings size={20}/><strong>Settings</strong></>}
          </div>
          <div className="header-actions"><span className="header-hint">Bubble Chat</span>          {activeView==='chat'&&roomOpen&&<button className="header-icon" title="Search messages" aria-label="Search messages" onClick={()=>{if(messageSearchOpen){setMessageSearchOpen(false);setMessageSearch('')}else setMessageSearchOpen(true)}}><Search size={18}/></button>}<button className="header-icon notification-header-button" title="Inbox" aria-label={`Inbox, ${notifications.filter((item)=>!item.read_at).length} unread`} onClick={()=>setActiveView('inbox')}><Bell size={18}/>{notifications.some((item)=>!item.read_at)&&<span className="header-unread-badge">{notifications.filter((item)=>!item.read_at).length>99?'99+':notifications.filter((item)=>!item.read_at).length}</span>}</button><button className="header-icon" title="Friends" onClick={()=>setActiveView('friends')}><Users size={18}/></button><button className="header-icon" title="Shop" onClick={()=>setActiveView('shop')}><Store size={18}/></button><button className="header-icon" title="Settings" onClick={()=>setActiveView('settings')}><Settings size={18}/></button></div>
        </header>

        <div className="workspace-content">
          {activeView==='inbox'&&<div className="page-stage inbox-stage"><div className="page-intro"><div><p className="eyebrow">YOUR ACTIVITY</p><h1>Inbox</h1><p>Catch up on friend requests and continue your recent conversations.</p></div><button className="discord-secondary" onClick={()=>setActiveView('requests')}><UserPlus size={16}/> Friend requests {requests.filter((request)=>request.receiver_id===user?.id).length||''}</button></div><div className="inbox-columns"><section className="inbox-panel"><div className="list-heading">Incoming requests <span>{requests.filter((request)=>request.receiver_id===user?.id).length}</span></div>{requests.filter((request)=>request.receiver_id===user?.id).length===0?<p className="sidebar-empty">No new requests.</p>:requests.filter((request)=>request.receiver_id===user?.id).map((request)=>{const profile=profiles.find((person)=>person.id===request.sender_id);return <div className="person-row" key={request.id}><span className="avatar-large">{(profile?.display_name||'F').slice(0,1).toUpperCase()}</span><div className="person-copy"><strong>{profile?.display_name||'Friend request'}</strong><small>@{profile?.username||'member'}</small></div><button className="discord-primary" onClick={()=>requestAction('accept_friend_request',request.id)}>Accept</button></div>})}</section><section className="inbox-panel"><div className="list-heading">Recent messages <span>{conversations.length}</span></div>{conversations.length===0?<p className="sidebar-empty">Your direct conversations will appear here.</p>:conversations.map((item)=>{const id=item.user_a===user?.id?item.user_b:item.user_a;const person=profiles.find((profile)=>profile.id===id);return <button className="inbox-conversation" key={item.id} onClick={()=>{setConversation(item);setRoomOpen(false);setActiveView('chat')}}><span className="avatar-large">{person?.avatar_url?<img src={person.avatar_url} alt=""/>:(person?.display_name||'F').slice(0,1).toUpperCase()}</span><span><strong>{person?.display_name||'Conversation'}</strong><small>@{person?.username||'member'} · Open conversation</small></span><ChevronRight size={17}/></button>})}</section></div><section className="inbox-panel notification-panel"><div className="list-heading">Notifications <span>{notifications.filter((item)=>!item.read_at).length} unread</span></div>{user?.is_anonymous?<p className="sidebar-empty">Notifications require a registered account.</p>:notifications.length===0?<p className="sidebar-empty">You're all caught up.</p>:notifications.map((item)=><button key={item.id} className={'notification-row '+(!item.read_at?'notification-unread':'')} onClick={()=>openNotification(item)}><span className="notification-mark"><Bell size={16}/></span><span className="notification-copy"><strong>{item.title}</strong><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString()}</time></span>{!item.read_at&&<span className="notification-dot"/>}</button>)}</section></div>}
          {activeView==='shop'&&<div className="page-stage shop-stage">
            <div className="page-intro"><div><p className="eyebrow">PROFILE CUSTOMISATION</p><h1>Your collection, your identity.</h1><p>Discover cosmetics, preview the look, add available items to your collection, then equip each slot independently.</p></div></div>
            <div className="shop-feature-banner"><div><span className="eyebrow">THE BUBBLE SHOP</span><h2>Collect a look. Make it yours.</h2><p>Avatar decorations, profile effects, frames and nameplates each have their own equipment slot. Bundles add a coordinated set to your collection.</p></div><span className="shop-banner-mark"><Sparkles size={38}/></span></div>
            <div className="shop-account-strip"><div><strong>{ownedCosmeticIds.length} owned</strong><span>items in your collection</span></div><button className="discord-secondary" onClick={()=>setShopCategory('avatar-decorations')}>Browse shop</button><button className="discord-secondary" onClick={()=>setShopCategory('collection')}>My collection</button></div>
            {(() => {
              const profile = profiles.find((person) => person.id === user?.id)
              const equipped = equippedCosmetics[user?.id || ''] || {}
              const previewFor = (slot: string) => {
                if (selectedCosmetic?.category === slot) return selectedCosmetic
                if (selectedCosmetic?.category === 'bundles') {
                  const componentId = selectedCosmetic.bundleItems.find((id) => SHOP_CATALOG.find((item) => item.id === id)?.category === slot)
                  if (componentId) return SHOP_CATALOG.find((item) => item.id === componentId)
                }
                return SHOP_CATALOG.find((item) => item.id === equipped[slot])
              }
              const previewDecoration = previewFor('avatar-decorations')
              const previewEffect = previewFor('profile-effects')
              const previewFrame = previewFor('profile-frames')
              const previewNameplate = previewFor('nameplates')
              const previewName = profile?.display_name || displayName || user?.user_metadata?.display_name || 'Your display name'
              const previewUsername = profile?.username || username || 'your_username'
              return <section className="shop-studio" aria-label="Live profile preview">
                <div className="shop-studio-copy">
                  <span className="eyebrow">LIVE PROFILE STUDIO</span>
                  <h2>Build your look before you equip it.</h2>
                  <p>Select any cosmetic below to preview it on your profile. Your existing equipment stays on the other slots.</p>
                  <div className="shop-studio-selected">{selectedCosmetic ? <><span>PREVIEWING</span><strong>{selectedCosmetic.name}</strong><small>{selectedCosmetic.category.replace(/-/g, ' ')}</small></> : <><span>YOUR CURRENT LOOK</span><strong>Profile preview</strong><small>Choose a cosmetic to try it on</small></>}</div>
                  {selectedCosmetic&&<button type="button" className="shop-studio-clear" onClick={()=>setDecoration('none')}>Clear preview</button>}
                </div>
                <div className={'shop-studio-profile '+(previewFrame?'has-frame':'')+(previewEffect?' has-effect':'')}>
                  {previewEffect&&<div className="shop-studio-effect-layer"><ShopCosmeticArt category="profile-effects" index={Number(previewEffect.id.slice(-2))-1} name={previewEffect.name}/></div>}
                  {previewFrame&&<div className="shop-studio-frame-layer"><ShopCosmeticArt category="profile-frames" index={Number(previewFrame.id.slice(-2))-1} name={previewFrame.name}/></div>}
                  <div className="shop-studio-cover" style={{backgroundColor:profilePrimaryColor,backgroundImage:profileBannerUrl?`linear-gradient(90deg,#11182bcc,#11182b55),url("${profileBannerUrl}")`:undefined}}><span> BUBBLE CHAT MEMBER </span><Sparkles size={19}/></div>
                  <div className="shop-studio-identity">
                    <div className={'shop-studio-avatar '+(previewDecoration?'has-decoration':'')}>{avatarUrl?<img src={avatarUrl} alt=""/>:previewName.slice(0,1).toUpperCase()}{previewDecoration&&<ShopCosmeticArt category="avatar-decorations" index={Number(previewDecoration.id.slice(-2))-1} name={previewDecoration.name} className="shop-studio-avatar-art"/>}</div>
                    <div className="shop-studio-name">
                      {previewNameplate&&<ShopCosmeticArt category="nameplates" index={Number(previewNameplate.id.slice(-2))-1} name={previewNameplate.name} className="shop-studio-nameplate-art"/>}
                      <strong className={previewNameplate?'has-nameplate':''}>{previewName}</strong>
                      <small>@{previewUsername}{pronouns ? ` · ${pronouns}` : ''}</small>
                      {customStatus && <span className="shop-studio-status">{statusEmoji || '💬'} {customStatus}</span>}
                    </div>
                  </div>
                  <p className="shop-studio-bio">{bio || profile?.bio || 'A little space to show your personality.'}</p>
                  <div className="shop-studio-slots">
                    {[previewDecoration,previewEffect,previewFrame,previewNameplate].map((item,index)=><span key={index} className={item?'is-filled':''}>{item?.name || ['Avatar','Effect','Frame','Nameplate'][index]}</span>)}
                  </div>
                </div>
              </section>
            })()}
            <div className="shop-toolbar"><div className="shop-section-heading"><div><h2>{shopCategory==='collection'?'Your collection':'Browse cosmetics'}</h2><p>{shopCategory==='collection'?'Everything you have collected and can equip':'100 original Bubble Chat cosmetics across five collections'}</p></div><span className="shop-free-tag">QA COLLECTION · NO CHARGES</span></div><label className="shop-search"><Search size={16}/><input value={shopSearch} onChange={(e)=>setShopSearch(e.target.value)} placeholder="Search cosmetics" aria-label="Search cosmetics"/>{shopSearch&&<button type="button" onClick={()=>setShopSearch('')} aria-label="Clear search">×</button>}</label></div>
            <div className="shop-category-tabs" role="tablist" aria-label="Shop categories">{SHOP_CATEGORIES.map((category)=><button type="button" role="tab" aria-selected={shopCategory===category.id} className={shopCategory===category.id?'active':''} key={category.id} onClick={()=>setShopCategory(category.id)}>{category.label}<span>{SHOP_CATALOG.filter((item)=>item.category===category.id).length}</span></button>)}<button type="button" role="tab" aria-selected={shopCategory==='collection'} className={shopCategory==='collection'?'active':''} onClick={()=>setShopCategory('collection')}>My collection<span>{ownedCosmeticIds.length}</span></button></div>
            <div className="shop-catalog-heading"><div><h2>{shopCategory==='collection'?'Owned cosmetics':SHOP_CATEGORIES.find((category)=>category.id===shopCategory)?.label}</h2><p>{shopCategory==='collection'?'Items you can equip on your profile':'Preview each item before adding it to your collection'}</p></div><span>{SHOP_CATALOG.filter((item)=>(shopCategory==='collection'?ownedCosmeticIds.includes(item.id):item.category===shopCategory)&&(!shopSearch.trim()||item.name.toLowerCase().includes(shopSearch.trim().toLowerCase()))).length} items</span></div>
            <div className="decoration-grid shop-catalog-grid">{SHOP_CATALOG.filter((item)=>(shopCategory==='collection'?ownedCosmeticIds.includes(item.id):item.category===shopCategory)&&(!shopSearch.trim()||item.name.toLowerCase().includes(shopSearch.trim().toLowerCase()))).map((item)=>{
              const owned=ownedCosmeticIds.includes(item.id); const equipped=equippedCosmetics[user?.id||'']?.[item.category]===item.id;
              return <article className={'decoration-card shop-item-card shop-item-'+item.category+' shop-variant-'+Number(item.id.slice(-2))+(equipped?' is-selected':'')} key={item.id}>
                <button type="button" className="shop-preview-button" onClick={()=>setDecoration(decoration===item.id?'':item.id)} aria-label={'Preview '+item.name}>
                  <div className="shop-real-preview-host"><ShopCosmeticPreview category={item.category} index={Number(item.id.slice(-2))-1} name={item.name}/></div>
                </button>
                <div className="decoration-card-copy"><div className="shop-item-title"><strong>{item.name}</strong>{equipped&&<span className="shop-equipped-tag">Equipped</span>}{owned&&!equipped&&<span className="shop-owned-tag">Owned</span>}</div><p>{item.description}</p>
                  {item.category==='bundles'&&<div className="shop-bundle-includes">Includes 4 matching cosmetics{item.bundleItems.every((id)=>ownedCosmeticIds.includes(id))?' · all collected':''}</div>}
                  {decoration===item.id&&<div className="shop-preview-note">Preview selected · {item.category.replace(/-/g,' ')}</div>}
                  {!user||user.is_anonymous?<div className="shop-auth-note">Sign in with a registered account to collect and equip cosmetics.</div>:item.category==='bundles'?<button className={owned?'discord-secondary':'discord-primary'} disabled={!!busy||owned} onClick={()=>collectCosmetic(item)}>{busy==='collect-'+item.id?'Adding…':owned?'In collection':'Collect bundle'}</button>:owned?<div className="shop-item-actions">{equipped?<button className="discord-secondary" disabled={!!busy} onClick={()=>unequipCosmetic(item.category)}>Unequip</button>:<button className="discord-primary" disabled={!!busy} onClick={()=>equipCosmetic(item)}>{busy==='equip-'+item.id?'Equipping…':'Equip'}</button>}</div>:<button className="discord-primary" disabled={!!busy} onClick={()=>collectCosmetic(item)}>{busy==='collect-'+item.id?'Adding…':'Add to collection'}</button>}
                </div>
              </article>
            })}</div>
            {SHOP_CATALOG.filter((item)=>(shopCategory==='collection'?ownedCosmeticIds.includes(item.id):item.category===shopCategory)&&(!shopSearch.trim()||item.name.toLowerCase().includes(shopSearch.trim().toLowerCase()))).length===0&&<div className="empty-panel"><Search size={25}/><h2>{shopCategory==='collection'?'Your collection is empty':'No matching cosmetics'}</h2><p>{shopCategory==='collection'?'Collect an available cosmetic to see it here.':'Try another search term.'}</p></div>}
            <div className="shop-equipped-summary"><strong>Equipped on your profile</strong><div>{['avatar-decorations','profile-effects','profile-frames','nameplates'].map((slot)=>{const id=equippedCosmetics[user?.id||'']?.[slot];const item=SHOP_CATALOG.find((entry)=>entry.id===id);return <div key={slot}><span>{SHOP_CATEGORIES.find((c)=>c.id===slot)?.label}</span><strong>{item?.name||'None equipped'}</strong></div>})}</div></div>
          </div>}
          {activeView==='servers'&&<div className="page-stage server-home-stage">
            <div className="server-home-hero"><div className="server-home-icon"><Server size={30}/></div><p className="eyebrow">YOUR COMMUNITIES</p><h1>{roomOpen&&room?'Welcome to your server':'Make a place to belong.'}</h1><p>{roomOpen&&room?'Your server is ready. Open the general channel to start talking, or invite people with your six-character code.':'Create a server for your friends or join one with an invite code. Your servers are the centre of Bubble Chat.'}</p>
              {roomOpen&&room&&<div className="server-code-pill"><span>SERVER INVITE CODE</span><strong>{room}</strong><button className="discord-secondary" onClick={()=>{navigator.clipboard.writeText(window.location.origin+'?room='+room);setCopied(true);window.setTimeout(()=>setCopied(false),1200)}}><Copy size={15}/>{copied?'Copied':'Copy invite'}</button></div>}
              <div className="server-home-actions"><button className="discord-primary" onClick={()=>roomOpen&&room?setActiveView('chat'):createRoom()} disabled={roomLoading}><Plus size={17}/>{roomOpen&&room?'Open # general':roomLoading?'Creating…':'Create a server'}</button><button className="discord-secondary" onClick={()=>{document.getElementById('server-join-code')?.focus()}}><Users size={17}/> Join a server</button></div>
            </div>
            <div className="server-feature-grid"><button className="server-feature-card" onClick={()=>roomOpen&&room?setActiveView('chat'):createRoom()}><span className="server-feature-icon"><Hash size={20}/></span><strong>{roomOpen&&room?'# general':'Text channels'}</strong><p>{roomOpen&&room?'Open your server’s general conversation.':'A shared place for messages, ideas and updates.'}</p><ChevronRight size={18}/></button><button className="server-feature-card" onClick={()=>setActiveView('friends')}><span className="server-feature-icon"><Users size={20}/></span><strong>Invite your people</strong><p>Find friends, send requests and start private conversations.</p><ChevronRight size={18}/></button><button className="server-feature-card" onClick={()=>setActiveView('shop')}><span className="server-feature-icon"><Palette size={20}/></span><strong>Make it yours</strong><p>Browse profile frames and decorations in the Shop.</p><ChevronRight size={18}/></button></div>
            {!roomOpen&&<div className="server-join-panel"><div><strong>Already have a server code?</strong><p>Enter the six-character invite code to join.</p></div><div className="server-join-controls"><input id="server-join-code" value={roomInput} onChange={(e)=>setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))} maxLength={6} placeholder="ABC123" aria-label="Server invite code"/><button className="discord-primary" onClick={joinRoom} disabled={roomLoading}>Join server</button></div></div>}
            {roomError&&<p className="inline-error" role="alert">{roomError}</p>}
          </div>}
          {activeView==='chat'&&(
            <div className="chat-stage">
              {roomOpen&&room?<>
                <div className="conversation-banner"><div><p className="eyebrow">TEXT CHANNEL · ROOM {room}</p><h1><Hash size={24}/> general</h1><p>A shared conversation for everyone in this room.</p></div><div className="room-header-tools"><button className="discord-secondary" onClick={()=>{navigator.clipboard.writeText(window.location.origin+'?room='+room);setCopied(true);window.setTimeout(()=>setCopied(false),1200)}}><Copy size={16}/>{copied?'Copied':'Copy invite link'}</button></div></div>
                {messageSearchOpen&&<label className="message-search"><Search size={16}/><input autoFocus value={messageSearch} onChange={(event)=>setMessageSearch(event.target.value)} placeholder="Search this conversation" aria-label="Search this conversation"/><button type="button" onClick={()=>{setMessageSearch('');setMessageSearchOpen(false)}} aria-label="Close message search"><X size={16}/></button></label>}
                <div className="message-feed" aria-live="polite">
                  {hasOlderRoomMessages&&<button type="button" className="discord-secondary" onClick={()=>void loadOlderRoomMessages()} disabled={loadingOlderRoomMessages}>{loadingOlderRoomMessages?'Loading older messages…':'Load older messages'}</button>}
                  {roomLoading&&<p className="feed-empty">Loading messages…</p>}
                  {!roomLoading&&roomMessages.length===0&&<div className="feed-empty"><span className="empty-icon"><Hash size={28}/></span><h2>This is the beginning of the room.</h2><p>Send the first message to get the conversation started.</p></div>}
                  {!roomLoading&&roomMessages.length>0&&roomMessages.filter((message)=>!messageSearch.trim()||message.body.toLowerCase().includes(messageSearch.trim().toLowerCase())).length===0&&<p className="feed-empty">No messages match this search.</p>}
                  {roomMessages.filter((message)=>!messageSearch.trim()||message.body.toLowerCase().includes(messageSearch.trim().toLowerCase())).map((m,index,array)=>{const previous=array[index-1];const grouped=previous&&previous.sender_name===m.sender_name&&new Date(m.created_at).getTime()-new Date(previous.created_at).getTime()<300000;const parentMessage=m.parent_message_id?roomMessages.find((message)=>message.id===m.parent_message_id):null;return <article id={'message-'+m.id} key={m.id} className={'message-row '+(grouped?'message-row-grouped':'')}><div className="message-avatar">{grouped?'':m.sender_name.slice(0,1).toUpperCase()}</div><div className="message-body">{!grouped&&<div className="message-meta"><strong>{m.sender_name}</strong><time>{new Date(m.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></div>}{m.parent_message_id&&<div className="reply-parent-preview" aria-label="Reply context"><span>↳ Replying to {parentMessage?.sender_name||'a message'}</span><p>{parentMessage?parentMessage.body:'Original message is not available in this view.'}</p></div>}<p>{renderRoomBody(m.body)}</p>{(roomAttachments[m.id]||[]).map((attachment)=><button type="button" key={attachment.id} className="message-attachment" onClick={()=>openRoomAttachment(attachment)}><ImagePlus size={14}/><span>{attachment.file_name}</span><small>{(attachment.size_bytes/1024/1024).toFixed(1)} MB</small></button>)}<div className="message-actions">{renderReactions(m.id,'room')}<button type="button" className="message-reply" onClick={()=>setReplyingTo(m)}>Reply</button></div></div></article>})}
                </div>

                <form className="message-composer" onSubmit={async(e)=>{e.preventDefault();const body=roomText.trim();if(!supabase||!user||!body||!room||busy==='room-send')return;setBusy('room-send');setRoomError('');try{const {data:sentMessage,error}=await supabase.from('chat_messages').insert({room_id:room,body,parent_message_id:replyingTo?.id||null,channel_id:activeChannelId||null}) .select('id,room_id,sender_id,sender_name,body,channel_id,parent_message_id,reaction,created_at').single();if(error||!sentMessage){setRoomError(error?.message||'Message was not sent. Please retry.')}else{setRoomMessages((previous)=>mergeById(previous,[sentMessage as RoomMessage]));if(roomTextRef.current.trim()===body){roomTextRef.current='';setRoomText('');setMentionQuery(null);setReplyingTo(null)}}}catch{setRoomError('Could not send message. Check your connection and retry.')}finally{setBusy('')} }}>{replyingTo&&<div className="replying-banner"><span>Replying to {replyingTo.sender_name}</span><button type="button" onClick={()=>setReplyingTo(null)} aria-label="Cancel reply"><X size={14}/></button></div>}<label className="composer-attachment" title="Attach a file"><ImagePlus size={17}/><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" disabled={!!busy} onChange={(e)=>{const file=e.target.files?.[0];void uploadRoomAttachment(file);e.currentTarget.value=''}}/></label><button type="button" className="composer-emoji" aria-label="Insert emoji" onClick={()=>{setReactionTarget(null);setEmojiPicker(emojiPicker==='room'?null:'room')}}>😊</button><input value={roomText} onChange={(e)=>{const value=e.target.value;roomTextRef.current=value;setRoomText(value);const match=value.match(/(?:^|\s)@([^@]*)$/);setMentionQuery(match?match[1]:null)}} placeholder={'Message #'+room} aria-label="Room message"/>{mentionQuery!==null&&roomMembers.filter((member)=>member.user_id!==user?.id&&member.display_name.toLowerCase().includes(mentionQuery.trim().toLowerCase())).length>0&&<div className="mention-suggestions" role="listbox" aria-label="Mention a room member">{roomMembers.filter((member)=>member.user_id!==user?.id&&member.display_name.toLowerCase().includes(mentionQuery.trim().toLowerCase())).slice(0,5).map((member)=><button type="button" key={member.user_id} role="option" onClick={()=>{const prefix=roomText.replace(/(^|\s)@[^@]*$/,'$1');setRoomText(prefix+'@'+member.display_name+' ');setMentionQuery(null)}}><span className="avatar-small">{member.display_name.slice(0,1).toUpperCase()}</span>{member.display_name}</button>)}</div>}<button disabled={!roomText.trim()} aria-label="Send room message"><Send size={18}/></button>{renderEmojiPicker('room')}</form>
              </>:conversation?<>
                <div className="conversation-banner compact"><div className="profile-heading"><span className="avatar-large">{other?.avatar_url?<img src={other.avatar_url} alt=""/>:(other?.display_name||'?').slice(0,1).toUpperCase()}</span><div><h1>{other?.display_name||'Private conversation'}</h1><p>@{other?.username||'member'} · Private messages</p></div></div><div className="conversation-actions"><button className="discord-secondary" onClick={()=>setActiveView('friends')}><Users size={16}/> Friends</button><button className="discord-danger" disabled={!!busy} onClick={()=>toggleBlockUser(otherId)}>{blockedUsers.includes(otherId)?'Unblock':'Block'}</button></div></div>
                <div className="message-feed" aria-live="polite">
                  {hasOlderPrivateMessages&&<button type="button" className="discord-secondary" onClick={()=>void loadOlderPrivateMessages()} disabled={loadingOlderPrivateMessages}>{loadingOlderPrivateMessages?'Loading older messages…':'Load older messages'}</button>}
                  {privateMessages.length===0&&<div className="feed-empty"><span className="empty-icon"><MessageCircle size={28}/></span><h2>This is the beginning of your conversation.</h2><p>Messages are visible to the two conversation members.</p></div>}
                  {privateMessages.map((m)=><article key={m.id} className="message-row"><div className="message-avatar">{m.sender_id===user?.id?(displayName||'Y').slice(0,1).toUpperCase():(other?.display_name||'F').slice(0,1).toUpperCase()}</div><div className="message-body"><div className="message-meta"><strong>{m.sender_id===user?.id?'You':other?.display_name||'Friend'}</strong><time>{new Date(m.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></div><p>{m.body}</p>{renderReactions(m.id,'private')}</div></article>)}
                </div>
                <form className="message-composer" onSubmit={(e)=>{e.preventDefault();sendPrivate()}}><button type="button" className="composer-emoji" aria-label="Insert emoji" onClick={()=>{setReactionTarget(null);setEmojiPicker(emojiPicker==='private'?null:'private')}}>😊</button><input value={privateText} onChange={(e)=>setPrivateText(e.target.value)} placeholder={'Message @'+(other?.username||'friend')} aria-label="Private message"/><button disabled={!privateText.trim()||busy==='private-send'} aria-label="Send private message"><Send size={18}/></button>{renderEmojiPicker('private')}</form>
              </>:<div className="welcome-stage"><div className="welcome-mark"><MessageCircle size={32}/></div><p className="eyebrow">YOUR CHAT WORKSPACE</p><h1>Good conversations start here.</h1><p className="welcome-copy">Open a room with a code or choose a friend from your direct messages. Your conversations stay in reach.</p><div className="welcome-actions"><button className="discord-primary" onClick={createRoom} disabled={roomLoading}><Plus size={17}/>{roomLoading?'Creating…':'Create a room'}</button><button className="discord-secondary" onClick={()=>setActiveView('discover')}><UserPlus size={17}/> Find people</button></div><div className="welcome-code"><input value={roomInput} onChange={(e)=>setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))} maxLength={6} placeholder="Enter a room code" aria-label="Enter a room code"/><button onClick={joinRoom}>Join room</button></div>{user?.is_anonymous&&<p className="welcome-note">Guest mode is active. Your chosen display name appears in room messages.</p>}</div>}
            </div>
          )}

          {activeView==='friends'&&<div className="page-stage"><div className="page-intro"><div><p className="eyebrow">YOUR PEOPLE</p><h1>Friends</h1><p>Start a private conversation with someone you have accepted.</p></div><button className="discord-primary" onClick={()=>setActiveView('discover')}><UserPlus size={17}/> Add a friend</button></div>
            {user?.is_anonymous?<div className="notice-panel">Friend features require a registered account. Create an account to use friends and private messages.</div>:<><div className="list-heading">All friends <span>{friends.length}</span></div>{friends.length===0&&<div className="empty-panel"><Users size={30}/><h2>No friends yet</h2><p>Find people by username or display name to send a friend request.</p></div>}<div className="people-list">{friends.map((p)=><div className="person-row" key={p.id}><span className="avatar-large">{p.avatar_url?<img src={p.avatar_url} alt=""/>:p.display_name.slice(0,1).toUpperCase()}</span><div className="person-copy"><strong>{p.display_name}</strong><small>@{p.username}</small></div><button className="discord-secondary" onClick={()=>openPrivate(p)}><MessageCircle size={16}/> Message</button></div>)}</div></>}
          </div>}

          {activeView==='requests'&&<div className="page-stage"><div className="page-intro"><div><p className="eyebrow">SOCIAL</p><h1>Friend requests</h1><p>Accept or decline incoming requests. Cancel requests you sent.</p></div></div>
            {user?.is_anonymous?<div className="notice-panel">Sign in with a registered account to manage friend requests.</div>:<><div className="list-heading">Incoming <span>{requests.filter((r)=>r.receiver_id===user?.id).length}</span></div><div className="people-list">{requests.filter((r)=>r.receiver_id===user?.id).map((r)=>{const p=profiles.find((x)=>x.id===r.sender_id);return <div className="person-row" key={r.id}><span className="avatar-large">{(p?.display_name||'F').slice(0,1).toUpperCase()}</span><div className="person-copy"><strong>{p?.display_name||'Friend request'}</strong><small>@{p?.username||'member'}</small></div><button className="discord-primary" onClick={()=>requestAction('accept_friend_request',r.id)}>Accept</button><button className="discord-danger" onClick={()=>requestAction('reject_friend_request',r.id)}>Decline</button></div>})}</div><div className="list-heading outgoing-heading">Sent <span>{requests.filter((r)=>r.sender_id===user?.id).length}</span></div><div className="people-list">{requests.filter((r)=>r.sender_id===user?.id).map((r)=>{const p=profiles.find((x)=>x.id===r.receiver_id);return <div className="person-row" key={r.id}><span className="avatar-large">{(p?.display_name||'F').slice(0,1).toUpperCase()}</span><div className="person-copy"><strong>{p?.display_name||'Pending request'}</strong><small>@{p?.username||'member'} · Pending</small></div><button className="discord-danger" onClick={()=>requestAction('cancel_friend_request',r.id)}>Cancel</button></div>})}</div>{requests.length===0&&<div className="empty-panel"><Bell size={28}/><h2>No pending requests</h2><p>When someone sends you a request, it will appear here.</p></div>}</>}
          </div>}

          {activeView==='discover'&&<div className="page-stage"><div className="page-intro"><div><p className="eyebrow">FIND YOUR PEOPLE</p><h1>Discover</h1><p>Search public profiles by username or display name.</p></div></div>{user?.is_anonymous?<div className="notice-panel">Sign in with a registered account to send friend requests.</div>:<><div className="discover-search"><Search size={18}/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search usernames or display names"/></div>{results.length===0?<div className="empty-panel"><Compass size={30}/><h2>Search for someone</h2><p>Type a name or username to find people and send a request.</p></div>:<div className="people-list">{results.map((p)=><div className="person-row" key={p.id}><span className="avatar-large">{p.avatar_url?<img src={p.avatar_url} alt=""/>:p.display_name.slice(0,1).toUpperCase()}</span><div className="person-copy"><strong>{p.display_name}</strong><small>@{p.username}</small></div><button className="discord-secondary" onClick={()=>sendRequest(p)} disabled={!!busy||friendships.some((f)=>(f.user_a===user?.id&&f.user_b===p.id)||(f.user_b===user?.id&&f.user_a===p.id))||requests.some((r)=>(r.sender_id===user?.id&&r.receiver_id===p.id)||(r.receiver_id===user?.id&&r.sender_id===p.id))}><UserPlus size={16}/>{friends.some((friend)=>friend.id===p.id)?'Friends':requests.some((r)=>(r.sender_id===user?.id&&r.receiver_id===p.id)||(r.receiver_id===user?.id&&r.sender_id===p.id))?'Request pending':'Add friend'}</button></div>)}</div>}</>}</div>}

          {activeView==='profile'&&<div className="page-stage"><div className="page-intro"><div><p className="eyebrow">ACCOUNT</p><h1>Profile and settings</h1><p>Update how people see you across Bubble Chat.</p></div><button type="button" className="discord-secondary" onClick={()=>setActiveView('shop')}><Sparkles size={15}/> Customize profile</button></div>{user?.is_anonymous?<div className="notice-panel">Guest profiles are temporary. Create an account to save a profile photo, username and bio.</div>:<div className={'profile-editor '+(equippedCosmetics[user?.id||'']?.['profile-frames']?'profile-frame-active ':'')+(equippedCosmetics[user?.id||'']?.['profile-effects']?'profile-effect-active':'')}>{equippedCosmetics[user?.id||'']?.['profile-effects']&&<div className="profile-edit-effect"><ShopCosmeticArt category="profile-effects" index={Number((equippedCosmetics[user?.id||'']?.['profile-effects']||'').slice(-2))-1} name="Equipped profile effect"/></div>}{equippedCosmetics[user?.id||'']?.['profile-frames']&&<div className="profile-edit-frame"><ShopCosmeticArt category="profile-frames" index={Number((equippedCosmetics[user?.id||'']?.['profile-frames']||'').slice(-2))-1} name="Equipped profile frame"/></div>}<div className="profile-cover" style={{backgroundImage:profileBannerUrl?`linear-gradient(90deg,#11182bcc,#11182b55),url("${profileBannerUrl}")`:undefined,backgroundColor:profilePrimaryColor}}><Sparkles size={22}/><span>YOUR BUBBLE PROFILE</span></div><div className="profile-edit-body"><div className={'profile-edit-avatar '+(equippedCosmetics[user?.id||'']?.['avatar-decorations']?'avatar-decoration-active':'')}>{avatarUrl?<img src={avatarUrl} alt="Profile avatar"/>:(displayName||username||'B') .slice(0,1).toUpperCase()}{equippedCosmetics[user?.id||'']?.['avatar-decorations']&&<ShopCosmeticArt category="avatar-decorations" index={Number((equippedCosmetics[user?.id||'']?.['avatar-decorations']||'').slice(-2))-1} name="Equipped avatar decoration" className="profile-edit-avatar-art"/>}</div><div className="profile-cosmetic-preview"><div className="profile-edit-nameplate">{equippedCosmetics[user?.id||'']?.['nameplates']&&<ShopCosmeticArt category="nameplates" index={Number((equippedCosmetics[user?.id||'']?.['nameplates']||'').slice(-2))-1} name="Equipped nameplate"/>}<strong className={`profile-display-name font-${displayNameFont} effect-${displayNameEffect} ${equippedCosmetics[user?.id||'']?.['nameplates']?'nameplate-active':''}`} style={{color:profileAccentColor}}>{displayName||username||'Your name'}</strong></div><small>{SHOP_CATALOG.find((item)=>item.id===equippedCosmetics[user?.id||'']?.['profile-effects'])?.name||'No profile effect equipped'}</small></div><label className="discord-secondary upload-control"><ImagePlus size={16}/> Change avatar<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e)=>uploadAvatar(e.target.files?.[0])}/></label><div className="profile-fields"><label>Display name<input aria-label="Display name" value={displayName} onChange={(e)=>setDisplayName(e.target.value)} maxLength={80}/><small className="profile-character-count">{displayName.length}/80</small></label><label>Username<input value={username} onChange={(e)=>setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,32))} maxLength={32}/><small className="profile-character-count">{username.length}/32 · letters, numbers and underscores</small></label><label>Pronouns <input value={pronouns} onChange={(e)=>setPronouns(e.target.value)} placeholder="e.g. they/them" maxLength={40}/></label><label>About me<textarea value={bio} onChange={(e)=>setBio(e.target.value)} maxLength={190} rows={4} placeholder="Tell people a little about yourself…"/><small className="profile-character-count">{bio.length}/190</small></label><label>Custom status <input value={customStatus} onChange={(e)=>setCustomStatus(e.target.value)} maxLength={128} placeholder="What are you up to?"/><small className="profile-character-count">{customStatus.length}/128</small></label><div className="profile-status-emoji-field"><label>Status emoji<input value={statusEmoji} onChange={(e)=>setStatusEmoji(e.target.value)} maxLength={8} placeholder="✨"/></label><div className="profile-emoji-options" aria-label="Quick status emoji choices">{['✨','🎮','🎧','💬','🌙','🔥','💜'].map((emoji)=><button type="button" key={emoji} aria-label={'Use '+emoji+' as status emoji'} aria-pressed={statusEmoji===emoji} className={statusEmoji===emoji?'is-selected':''} onClick={()=>setStatusEmoji(emoji)}>{emoji}</button>)}</div></div></div><section className="profile-live-preview" aria-label="Live profile preview" style={{backgroundColor:profilePrimaryColor,borderColor:profileAccentColor}}>
  <div className="profile-live-preview-label"><span>LIVE PREVIEW</span><small>Updates as you customise</small></div>
  {equippedCosmetics[user?.id||'']?.['profile-effects']&&<div className="profile-live-effect"><ShopCosmeticArt category="profile-effects" index={Number((equippedCosmetics[user?.id||'']?.['profile-effects']||'').slice(-2))-1} name="Equipped profile effect"/></div>}
  {equippedCosmetics[user?.id||'']?.['profile-frames']&&<div className="profile-live-frame"><ShopCosmeticArt category="profile-frames" index={Number((equippedCosmetics[user?.id||'']?.['profile-frames']||'').slice(-2))-1} name="Equipped profile frame"/></div>}
  <div className="profile-live-cover" style={{backgroundImage:profileBannerUrl?'linear-gradient(90deg,#11182b99,#11182b22),url("'+profileBannerUrl+'")':undefined,backgroundColor:profilePrimaryColor}}/>
  <div className="profile-live-content">
    <span className="profile-live-avatar">{avatarUrl?<img src={avatarUrl} alt="Profile avatar preview"/>:(displayName||username||'B').slice(0,1).toUpperCase()}{equippedCosmetics[user?.id||'']?.['avatar-decorations']&&<ShopCosmeticArt category="avatar-decorations" index={Number((equippedCosmetics[user?.id||'']?.['avatar-decorations']||'').slice(-2))-1} name="Equipped avatar decoration" className="profile-live-avatar-art"/>}</span>
    <div className="profile-live-identity">
      <div className="profile-live-nameplate">{equippedCosmetics[user?.id||'']?.['nameplates']&&<ShopCosmeticArt category="nameplates" index={Number((equippedCosmetics[user?.id||'']?.['nameplates']||'').slice(-2))-1} name="Equipped nameplate"/>}<strong className={"profile-display-name font-"+displayNameFont+" effect-"+displayNameEffect} style={{color:profileAccentColor}}>{displayName||'Your display name'}</strong></div>
      <small>@{username||'username'} {pronouns?'· '+pronouns:''}</small>
      {customStatus&&<p>{statusEmoji||'💬'} {customStatus}</p>}
    </div>
    <div className="profile-live-bio">{bio||'Your About Me will appear here.'}</div>
  </div>
</section>
                  <section className="profile-appearance-controls" aria-label="Profile appearance">
                    <div className="profile-control-heading"><strong>Profile appearance</strong><small>Choose the colours and name treatment shown on your profile.</small></div><div className="profile-color-presets" aria-label="Colour themes">{[{label:'Violet',primary:'#5865f2',accent:'#bca7ff'},{label:'Ocean',primary:'#176b87',accent:'#8de4f2'},{label:'Rose',primary:'#81466f',accent:'#ffc0dd'},{label:'Ember',primary:'#8a4b32',accent:'#ffc28b'}].map((preset)=><button type="button" key={preset.label} className={'profile-preset-swatch '+(profilePrimaryColor===preset.primary&&profileAccentColor===preset.accent?'is-active':'')} aria-pressed={profilePrimaryColor===preset.primary&&profileAccentColor===preset.accent} onClick={()=>{setProfilePrimaryColor(preset.primary);setProfileAccentColor(preset.accent)}}><span style={{background:'linear-gradient(135deg,'+preset.primary+','+preset.accent+')'}}/><small>{preset.label}</small></button>)}</div>
                    <div className="profile-color-row">
                      <label>Primary colour<input aria-label="Profile primary colour" type="color" value={profilePrimaryColor} onChange={(e)=>setProfilePrimaryColor(e.target.value)}/></label>
                      <label>Accent colour<input aria-label="Profile accent colour" type="color" value={profileAccentColor} onChange={(e)=>setProfileAccentColor(e.target.value)}/></label>
                    </div>
                    <div className="profile-banner-actions"><label className="profile-banner-upload">Profile banner <span>{busy==='banner'?'Uploading…':profileBannerUrl?'Change banner':'Upload banner'}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy} onChange={(e)=>{void uploadProfileBanner(e.target.files?.[0]);e.currentTarget.value=''}}/></label>{profileBannerUrl&&<button type="button" className="profile-banner-remove" onClick={()=>setProfileBannerUrl('')}>Remove banner</button>}</div>
                    <div className="profile-style-row">
                      <label>Display name font<select aria-label="Display name font" value={displayNameFont} onChange={(e)=>setDisplayNameFont(e.target.value)}><option value="default">Classic</option><option value="serif">Serif</option><option value="mono">Monospace</option><option value="rounded">Rounded</option></select></label>
                      <label>Name effect<select aria-label="Display name effect" value={displayNameEffect} onChange={(e)=>setDisplayNameEffect(e.target.value)}><option value="none">None</option><option value="glow">Soft glow</option><option value="gradient">Violet gradient</option><option value="outline">Outline</option></select></label>
                    </div>
                  </section>
                  {profileSaveMessage&&<p className="profile-save-message" role="status" aria-live="polite">{profileSaveMessage}</p>}<div className="profile-actions"><button className="discord-danger" onClick={signOut}>Sign out</button><button className="discord-primary" onClick={saveProfile} disabled={!!busy}>{busy==='profile'?'Saving…':'Save changes'}</button></div></div></div>}</div>}
          {activeView==='settings'&&<div className="page-stage settings-stage"><div className="page-intro"><div><p className="eyebrow">PREFERENCES</p><h1>Settings</h1><p>Manage your account and Bubble Chat workspace.</p></div></div><div className="settings-group"><p className="settings-group-label">ACCOUNT</p><button className="settings-row" onClick={()=>setActiveView('profile')}><span className="settings-row-icon"><CircleUserRound size={19}/></span><span><strong>Profile customisation</strong><small>Avatar, display name, bio and decoration</small></span><ChevronRight size={18}/></button><button className="settings-row" onClick={()=>setActiveView('friends')}><span className="settings-row-icon"><Users size={19}/></span><span><strong>Friends and requests</strong><small>Manage your connections</small></span><ChevronRight size={18}/></button></div><div className="settings-group"><p className="settings-group-label">PERSONALISATION</p><button className="settings-row" onClick={()=>setActiveView('shop')}><span className="settings-row-icon"><Store size={19}/></span><span><strong>Shop and decorations</strong><small>Browse profile cosmetics</small></span><ChevronRight size={18}/></button><div className="settings-row settings-static"><span className="settings-row-icon"><Palette size={19}/></span><span><strong>Theme</strong><small>Discord-inspired dark palette</small></span><span className="settings-value">Current</span></div></div><div className="settings-group"><p className="settings-group-label">NOTIFICATIONS</p>{([
  ['room_messages','Room messages','New messages in rooms you joined'],
  ['mentions','Mentions','When someone tags your display name or username'],
  ['private_messages','Private messages','Messages in your direct conversations'],
  ['friend_requests','Friend requests','Incoming requests and accepted requests']
] as const).map(([key,label,description])=><button type="button" key={key} className="settings-row" aria-pressed={notificationPreferences[key]} onClick={()=>saveNotificationPreference(key,!notificationPreferences[key])}><span><strong>{label}</strong><small>{description}</small></span><span className={'settings-value '+(notificationPreferences[key]?'preference-on':'')}>{notificationPreferences[key]?'On':'Off'}</span></button>)}</div><div className="settings-group"><p className="settings-group-label">PRIVACY</p>{blockedUsers.length===0?<div className="settings-row settings-static"><span><strong>No blocked users</strong><small>People you block cannot contact you through private conversations.</small></span></div>:blockedUsers.map((id)=>{const person=profiles.find((profile)=>profile.id===id);return <div className="settings-row" key={id}><span><strong>{person?.display_name||'Blocked account'}</strong><small>@{person?.username||id.slice(0,8)}</small></span><button className="discord-secondary" disabled={!!busy} onClick={()=>toggleBlockUser(id)}>Unblock</button></div>})}</div><div className="settings-group"><p className="settings-group-label">SESSION</p><div className="settings-row settings-static"><span className="settings-row-icon"><ShieldCheck size={19}/></span><span><strong>{user?.is_anonymous?'Guest session':'Signed-in session'}</strong><small>{user?.email||'Your session is stored by Supabase Auth'}</small></span></div><button className="settings-row settings-logout" onClick={signOut}><span className="settings-row-icon"><Settings size={19}/></span><span><strong>Log out</strong><small>Sign out of this device</small></span><ChevronRight size={18}/></button></div></div>}
          {authError&&user&&<p className="inline-error" role="alert">{authError}</p>}
          {socialError&&<p className="inline-error" role="alert">{socialError}</p>}
        </div>
      </section>

      <aside className="details-sidebar">
        {activeView==='chat'&&roomOpen&&room?<><div className="details-heading">Room details</div><div className="room-detail-card"><span className="room-detail-icon"><Hash size={21}/></span><strong>Room {room}</strong><p>Anyone with the code can request to join.</p><button className="discord-secondary" onClick={()=>{navigator.clipboard.writeText(window.location.origin+'?room='+room);setCopied(true);window.setTimeout(()=>setCopied(false),1200)}}><Copy size={15}/>{copied?'Copied':'Copy invite'}</button></div><div className="details-heading">Members <span>{roomMembers.length} · {onlineRoomUsers.length} online</span></div>{roomMembers.map((m)=><div className="member-row" key={m.user_id}><span className="avatar-small">{m.display_name.slice(0,1).toUpperCase()}</span><span>{m.display_name}{m.user_id===user?.id?' (you)':''}{roomMemberRoles[m.user_id]&&roomMemberRoles[m.user_id]!=='member'?<small className="member-role-label">{roomMemberRoles[m.user_id]}</small>:null}</span>{user&&roomMemberRoles[user.id]==='owner'&&m.user_id!==user.id?<button className="member-role-toggle" onClick={()=>setRoomRole(m.user_id,roomMemberRoles[m.user_id]||'member')}>{roomMemberRoles[m.user_id]==='moderator'?'Remove mod':'Make mod'}</button>:null}<span className={'presence-indicator '+(onlineRoomUsers.includes(m.user_id)?'online':'')} title={onlineRoomUsers.includes(m.user_id)?'Online':'Offline'}/></div>)}</>:
         activeView==='chat'&&other?<><div className={'details-heading '+(equippedCosmetics[other.id]?.['profile-effects']?'profile-effect-active':'')}>Profile</div><div className={'profile-mini '+(equippedCosmetics[other.id]?.['profile-frames']?'profile-frame-active ':'')+(equippedCosmetics[other.id]?.['profile-effects']?'profile-effect-active':'')} style={{backgroundColor:other.profile_primary_color||'#202943',borderColor:other.profile_accent_color||'#59638a'}}> {other.profile_banner_url&&<div className="profile-mini-cover" style={{backgroundImage:`linear-gradient(90deg,#11182b99,#11182b33),url("${other.profile_banner_url}")`}}/>}{equippedCosmetics[other.id]?.['profile-frames']&&<div className="profile-mini-frame"><ShopCosmeticArt category="profile-frames" index={Number(equippedCosmetics[other.id]['profile-frames'].slice(-2))-1} name="Profile frame"/></div>}{equippedCosmetics[other.id]?.['profile-effects']&&<div className="profile-mini-effect"><ShopCosmeticArt category="profile-effects" index={Number(equippedCosmetics[other.id]['profile-effects'].slice(-2))-1} name="Profile effect"/></div>}<span className={'avatar-profile '+(equippedCosmetics[other.id]?.['avatar-decorations']?'avatar-decoration-active':'')}>{other.avatar_url?<img src={other.avatar_url} alt=""/>:other.display_name.slice(0,1).toUpperCase()}{equippedCosmetics[other.id]?.['avatar-decorations']&&<ShopCosmeticArt category="avatar-decorations" index={Number(equippedCosmetics[other.id]['avatar-decorations'].slice(-2))-1} name="Avatar decoration" className="profile-mini-avatar-art"/>}</span><div className="profile-mini-nameplate">{equippedCosmetics[other.id]?.['nameplates']&&<ShopCosmeticArt category="nameplates" index={Number(equippedCosmetics[other.id]['nameplates'].slice(-2))-1} name="Nameplate"/>}<strong className={`profile-display-name font-${other.display_name_font||'default'} effect-${other.display_name_effect||'none'} ${equippedCosmetics[other.id]?.nameplates?'nameplate-active':''}`} style={{color:other.profile_accent_color||'#bca7ff'}}>{other.display_name}</strong></div><small>@{other.username}{other.pronouns ? ` · ${other.pronouns}` : ''}</small>{other.custom_status&&<p className="profile-mini-status">{other.status_emoji||'💬'} {other.custom_status}</p>}<p>{other.bio||'No bio added yet.'}</p><button className="discord-danger block-profile-button" disabled={!!busy} onClick={()=>toggleBlockUser(other.id)}>{blockedUsers.includes(other.id)?'Unblock user':'Block user'}</button></div></>:
        <><div className="details-heading">Your friends</div>{friends.slice(0,8).map((p)=><button className="member-row member-button" key={p.id} onClick={()=>openPrivate(p)}><span className="avatar-small">{p.display_name.slice(0,1).toUpperCase()}</span><span>{p.display_name}</span></button>)}{friends.length===0&&<p className="details-empty">Friends you accept will appear here.</p>}<div className="details-tip"><ShieldCheck size={18}/><p>Private conversations remain available to their original members after unfriending, unless blocked.</p></div></>}
      </aside>

      <nav className="mobile-nav" aria-label="Main navigation">
        <button aria-current={activeView==='servers'?'page':undefined} className={activeView==='servers'?'active':''} onClick={()=>{setActiveView('servers');setMobileSidebarOpen(false)}}><Server size={20}/><span>Servers</span></button>
        <button aria-current={activeView==='chat'?'page':undefined} className={activeView==='chat'?'active':''} onClick={()=>{setActiveView('chat');setMobileSidebarOpen(false)}}><MessageCircle size={20}/><span>Messages</span></button>
        <button aria-current={activeView==='inbox'||activeView==='requests'?'page':undefined} className={activeView==='inbox'||activeView==='requests'?'active':''} onClick={()=>{setActiveView('inbox');setMobileSidebarOpen(false)}}><Bell size={20}/><span>Inbox</span>{notifications.some((item)=>!item.read_at)&&<i className="mobile-unread-dot"/>}</button>
        <button aria-current={activeView==='friends'?'page':undefined} className={activeView==='friends'?'active':''} onClick={()=>{setActiveView('friends');setMobileSidebarOpen(false)}}><Users size={20}/><span>Friends</span></button>
        <button aria-current={activeView==='shop'?'page':undefined} className={activeView==='shop'?'active':''} onClick={()=>{setActiveView('shop');setMobileSidebarOpen(false)}}><Store size={20}/><span>Shop</span></button>
        <button aria-current={activeView==='settings'||activeView==='profile'?'page':undefined} className={activeView==='settings'||activeView==='profile'?'active':''} onClick={()=>{setActiveView('settings');setMobileSidebarOpen(false)}}><Settings size={20}/><span>Settings</span></button>
      </nav>

      {authReady&&!user&&supabase&&<div className="auth-overlay"><form onSubmit={(e)=>{e.preventDefault();if(guestMode)void startGuestSession();else void authenticate()}} className="auth-card auth-card-reference">
        <div className="auth-brand"><span className="rail-logo">b.</span><div><strong>Bubble Chat</strong><small>Your conversations, connected.</small></div></div>
        {guestMode ? <>
          <div className="auth-heading"><p className="eyebrow">GUEST ACCESS</p><h2>Continue as a guest.</h2><p>Choose a temporary name to enter a room. No account or email is required.</p></div>
          <label className="form-label">Guest display name<input required maxLength={24} value={guestName} onChange={(e)=>setGuestName(e.target.value.slice(0,24))} placeholder="Name shown in rooms" className="form-input"/></label>
          {authError&&<p className="auth-error" role="alert">{authError}</p>}
          <button type="button" disabled={busy==='guest'||busy==='auth'} onClick={()=>void startGuestSession()} className="discord-primary full-width">{busy==='guest'?'Connecting…':'Start guest session'}</button>
          <button type="button" onClick={()=>{setGuestMode(false);setAuthError('')}} className="auth-switch">Back to account sign up</button>
        </> : <>
          <div className="auth-heading"><p className="eyebrow">{authMode==='sign-up'?'CREATE AN ACCOUNT':'WELCOME BACK'}</p><h2>{authMode==='sign-up'?'Make your space.':'Sign in to Bubble Chat'}</h2><p>Use your email to continue.</p></div>
          {authMode==='sign-up'&&<><label className="form-label">Display name<input required value={displayName} onChange={(e)=>setDisplayName(e.target.value)} placeholder="Your name" className="form-input"/></label><label className="form-label">Username<input required value={username} onChange={(e)=>setUsername(e.target.value)} placeholder="Choose a username" className="form-input"/></label></>}
          <label className="form-label">Email<input required type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="you@example.com" className="form-input"/></label>
          <label className="form-label">Password<input required minLength={8} type="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="At least 8 characters" className="form-input"/></label>
          {authMode==='sign-in'&&<button type="button" disabled={!!busy} onClick={sendPasswordReset} className="text-button">{busy==='reset'?'Sending reset link…':'Forgot password?'}</button>}
          {authError&&<p className={signupAwaitingConfirmation?'auth-confirmation-message':'auth-error'} role={signupAwaitingConfirmation?'status':'alert'} aria-live="polite">{authError}</p>}
          {signupAwaitingConfirmation&&<div className="auth-confirmation-actions">
            <button type="button" disabled={!!busy} onClick={()=>void resendSignupConfirmation()} className="discord-secondary full-width">{busy==='resend-confirmation'?'Requesting email…':'Resend confirmation email'}</button>
            <button type="button" disabled={!!busy} onClick={()=>{setAuthError('');setSignupAwaitingConfirmation(false);setAuthMode('sign-in')}} className="auth-switch">I confirmed my email — sign in</button>
          </div>}
          <button disabled={!!busy} className="discord-primary full-width">{busy==='auth'?'Please wait…':authMode==='sign-up'?'Create account':'Sign in'}</button>
          <button type="button" onClick={()=>{setAuthError('');setSignupAwaitingConfirmation(false);setAuthMode(authMode==='sign-up'?'sign-in':'sign-up')}} className="auth-switch">{authMode==='sign-up'?'Already have an account? Sign in':'New to Bubble Chat? Create an account'}</button>
          <div className="auth-alternative"><span>OR</span></div>
          <button type="button" disabled={!!busy} onClick={()=>{setGuestMode(true);setAuthError('');setSignupAwaitingConfirmation(false)}} className="discord-secondary full-width">Continue as guest</button>
        </>}
      </form></div>}
    </main>
  )

}
