import { useState, useRef, useEffect, useCallback, memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Music2,
    Briefcase,
    ArrowLeft,
    Sparkles,
    Wand2,
    History as HistoryIcon,
    Trash2,
    RefreshCw,
    Music,
    Mic,
    Plus,
    Monitor,
    Smartphone,
    Play,
    Settings,
    Layers,
    ChevronRight,
    ChevronLeft,
    Info,
    CheckCircle2,
    Zap,
    Video,
    Image as ImageIcon,
    Maximize2,
    Minimize2,
    Volume2,
    VolumeX,
    X,
    Scissors,
    FileAudio,
    Timer,
    Palette,
    Sparkle,
    Download,
    Copy,
    Type,
    RotateCw,
    Crop,
    ZoomIn,
    MonitorPlay,
    Film,
    Crown,
    Settings2,
    Check,
    Pause,
    Undo2,
    Redo2,
    ScanLine,
    AlignLeft,
    AlignCenter,
    AlignRight,
    Bold,
    Italic,
    MessageSquare,
    Edit2,
    Star,
    HelpCircle,
    Upload,
    Sliders,
    Activity,
    Ban,
    Sunrise,
    Wind,
    Vibrate,
    Flashlight,
    Tv,
    Clock3,
    Crosshair,
    Droplets,
    MoveHorizontal,
    MoveRight,
    Square,
    Gauge,
    CircleOff,
    Clapperboard,
    MoonStar,
    Sun,
    Snowflake,
    Contrast,
    Smile,
    Lightbulb,
    Aperture
} from "lucide-react";
import { useNavigate, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { buildApiUrl } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { useAspectRatio, PRESET_RATIOS } from "./hooks/useAspectRatio";
import { AspectRatioCard } from "./components/AspectRatioCard";
import { generateThumbnail } from "@/lib/thumbnail";
import { CustomRatioModal } from "./components/CustomRatioModal";
import { SlidersHorizontal } from "lucide-react";
import { TimelineHub } from "./components/TimelineHub";
import { CommandAgentPanel } from "./components/CommandAgentPanel";

import { PremiumModal } from "@/components/premium-modal";
import { MusicPickerModal } from "@/components/editor/music-picker-modal";
import { MusicStrip } from "@/components/editor/music-strip";
import { useMusicContext } from "@/context/music-context";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";

const Youtube = ({ className, size = 24, ...props }: React.SVGProps<SVGSVGElement> & { size?: number | string }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...props}
    >
        <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
        <polygon points="10 15 15 12 10 9" fill="currentColor" />
    </svg>
);

const Instagram = ({ className, size = 24, ...props }: React.SVGProps<SVGSVGElement> & { size?: number | string }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...props}
    >
        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
);

async function extractAudioFromVideoFile(videoFile: File): Promise<File> {
    if (!videoFile.type.startsWith("video/")) {
        throw new Error("Please select a video file to extract audio from.");
    }

    const objectUrl = URL.createObjectURL(videoFile);
    const video = document.createElement("video");
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.crossOrigin = "anonymous";

    await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error("Unable to load video file for audio extraction (timeout)."));
        }, 15000);

        video.onloadedmetadata = () => {
            clearTimeout(timeout);
            resolve();
        };
        video.onerror = () => {
            clearTimeout(timeout);
            reject(new Error("Unable to load video file for audio extraction."));
        };
    });

    const captureStream = (video as any).captureStream || (video as any).mozCaptureStream;
    if (!captureStream) {
        URL.revokeObjectURL(objectUrl);
        throw new Error("Audio extraction requires browser support for video.captureStream(). Please try a different browser (Chrome, Firefox, or Edge).");
    }

    const stream = captureStream.call(video) as MediaStream;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
        URL.revokeObjectURL(objectUrl);
        throw new Error("No audio track was detected in the selected video. Make sure the video file contains audio.");
    }

    // Find supported MIME type
    let mimeType = "audio/webm";
    const possibleMimeTypes = [
        "audio/webm;codecs=opus",
        "audio/webm;codecs=vp9",
        "audio/webm",
        "audio/mp4",
        "audio/mpeg"
    ];

    for (const type of possibleMimeTypes) {
        if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
            mimeType = type;
            break;
        }
    }

    let recorder: MediaRecorder;
    try {
        recorder = new MediaRecorder(stream, { mimeType });
    } catch (error) {
        URL.revokeObjectURL(objectUrl);
        throw new Error(`Failed to initialize audio recorder. Your browser may not support audio recording. ${error instanceof Error ? error.message : ''}`);
    }

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
            chunks.push(event.data);
        }
    };

    const recordedBlobPromise = new Promise<Blob>((resolve, reject) => {
        const recordingTimeout = setTimeout(() => {
            reject(new Error("Audio extraction took too long and was cancelled."));
        }, 300000); // 5 minute timeout

        recorder.onstop = () => {
            clearTimeout(recordingTimeout);
            resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.onerror = (event) => {
            clearTimeout(recordingTimeout);
            reject(new Error(`Audio extraction failed: ${event.error?.message || 'Unknown error'}`));
        };
    });

    recorder.start();
    try {
        await video.play().catch(() => { });
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        if (duration > 0) {
            await new Promise<void>((resolve) => {
                video.onended = () => resolve();
                setTimeout(resolve, duration * 1000 + 500);
            });
        } else {
            await new Promise((resolve) => setTimeout(resolve, 3000));
        }
    } catch (error) {
        if (recorder.state !== "inactive") {
            recorder.stop();
        }
        URL.revokeObjectURL(objectUrl);
        throw error;
    } finally {
        if (recorder.state !== "inactive") {
            recorder.stop();
        }
        URL.revokeObjectURL(objectUrl);
    }

    const audioBlob = await recordedBlobPromise;
    if (audioBlob.size === 0) {
        throw new Error("Failed to extract audio - the resulting audio file is empty. Please try with a different video.");
    }

    const outputName = `${videoFile.name.replace(/\.[^/.]+$/, "")}.webm`;
    return new File([audioBlob], outputName, { type: audioBlob.type || "audio/webm" });
}

const editingStyles = [
    {
        id: "youtube",
        title: "YouTube Edit",
        description: "Professional vlog style",
        icon: Youtube,
        gradient: "from-red-500/20 to-red-600/20",
        ratio: '16:9'
    },
    {
        id: "instagram",
        title: "Instagram Reel",
        description: "Vertical trendy format",
        icon: Instagram,
        gradient: "from-pink-500/20 to-fuchsia-600/20",
        ratio: '9:16'
    },
    {
        id: "cinematic",
        title: "Cinematic Film",
        description: "Ultra-wide cinematic look",
        icon: Film,
        gradient: "from-purple-500/20 to-fuchsia-600/20",
        ratio: '21:9'
    },
    {
        id: "professional",
        title: "Professional Clean",
        description: "Polished corporate look",
        icon: Briefcase,
        gradient: "from-gray-700/20 to-gray-900/20",
        ratio: '16:9'
    },
];

const textFontOptions = [
    { id: 'serif', label: 'SERIF FONT', family: 'Georgia, Times New Roman, serif' },
    { id: 'sans', label: 'SANS SERIF FONT', family: 'Helvetica, Arial, sans-serif' },
    { id: 'script', label: 'SCRIPT FONT', family: 'Brush Script MT, cursive' },
    { id: 'display', label: 'DISPLAY FONT', family: 'Impact, fantasy' },
    { id: 'mono', label: 'MONOSPACE FONT', family: 'Courier New, monospace' },
    { id: 'handwritten', label: 'HANDWRITTEN FONT', family: 'Comic Sans MS, cursive' },
    { id: 'slab', label: 'SLAB SERIF FONT', family: 'Rockwell, Roboto Slab, serif' },
    { id: 'brush', label: 'BRUSH FONT', family: 'Segoe Script, Brush Script MT, cursive' },
    { id: 'calligraphy', label: 'CALLIGRAPHY FONT', family: 'Lucida Calligraphy, cursive' },
    { id: 'vintage', label: 'VINTAGE FONT', family: 'Copperplate, Papyrus, serif' },
];

const CAPTION_LANGUAGES = [
    { id: 'en', label: 'English', name: 'English' },
    { id: 'es', label: 'Spanish', name: 'Español' },
    { id: 'fr', label: 'French', name: 'Français' },
    { id: 'de', label: 'German', name: 'Deutsch' },
    { id: 'it', label: 'Italian', name: 'Italiano' },
    { id: 'pt', label: 'Portuguese', name: 'Português' },
    { id: 'ja', label: 'Japanese', name: '日本語' },
    { id: 'zh', label: 'Chinese', name: '中文' },
    { id: 'ko', label: 'Korean', name: '한국어' },
    { id: 'ru', label: 'Russian', name: 'Русский' },
    { id: 'ar', label: 'Arabic', name: 'العربية' },
    { id: 'hi', label: 'Hindi', name: 'हिंदी' },
];

const CAPTION_STYLE_PRESETS = [
    { id: 'modern', label: 'Modern', description: 'Clean & Contemporary', fontId: 'sans', fontSize: 36, color: '#FFFFFF', bgEnabled: true, bgColorHex: '#000000', bold: true, italic: false, outline: false, alignment: 'center' as const },
    { id: 'cinematic', label: 'Cinematic', description: 'Film-style subtitles', fontId: 'serif', fontSize: 42, color: '#FFFFFF', bgEnabled: true, bgColorHex: '#1a1a1a', bold: true, italic: false, outline: true, alignment: 'center' as const },
    { id: 'neon', label: 'Neon', description: 'Vibrant & Bold', fontId: 'display', fontSize: 48, color: '#00FF00', bgEnabled: true, bgColorHex: '#000000', bold: true, italic: false, outline: true, alignment: 'center' as const },
    { id: 'retro', label: 'Retro', description: 'Vintage style', fontId: 'vintage', fontSize: 40, color: '#FFD700', bgEnabled: true, bgColorHex: '#663300', bold: true, italic: false, outline: false, alignment: 'center' as const },
    { id: 'comic', label: 'Comic', description: 'Fun & Playful', fontId: 'handwritten', fontSize: 38, color: '#FF00FF', bgEnabled: true, bgColorHex: '#FFFF00', bold: true, italic: true, outline: false, alignment: 'center' as const },
    { id: 'elegant', label: 'Elegant', description: 'Sophisticated', fontId: 'calligraphy', fontSize: 44, color: '#E8D5C4', bgEnabled: false, bgColorHex: '#000000', bold: false, italic: true, outline: false, alignment: 'center' as const },
];

const QUICK_TOOLS = [
    { id: 'effects', icon: Sparkle, label: 'Effects', color: 'text-amber-300' },
    { id: 'transitions', icon: Layers, label: 'Transitions', color: 'text-purple-300' },
    { id: 'filters', icon: Palette, label: 'Filters', color: 'text-pink-300' },
    { id: 'speed', icon: Timer, label: 'Speed', color: 'text-purple-300' },
    { id: 'trim', icon: Scissors, label: 'Trim', color: 'text-green-300' },
    { id: 'copy', icon: Copy, label: 'Copy', color: 'text-blue-300' },
    { id: 'text-tool', icon: Type, label: 'Text', color: 'text-fuchsia-300' },
    { id: 'rotate', icon: RotateCw, label: 'Rotate', color: 'text-fuchsia-300' },
    { id: 'volume', icon: Volume2, label: 'Volume', color: 'text-purple-300' },
    { id: 'crop', icon: Crop, label: 'Crop', color: 'text-red-300' },
    { id: 'zoom', icon: ZoomIn, label: 'Zoom', color: 'text-yellow-300' },
    { id: 'keyframe', icon: MonitorPlay, label: 'Keyframe', color: 'text-emerald-300' },
    { id: 'captions', icon: MessageSquare, label: 'Captions', color: 'text-green-300' },
];

const CANVAS_PREVIEW_EFFECTS = [
    'green-screen',
    'glitch',
    'motion-tracking',
    'old-tv',
    'soft-glow',
    'retro-film',
    'shake',
    'rgb-split',
    'film-grain',
];

const CANVAS_PREVIEW_FILTERS = [
    'vintage',
];

// TimelineHub is now imported from "./components/TimelineHub"


/* ─────────────────── Filmora-Style Left Panel ─────────────────── */
const FilmoraLeftPanel = memo(({
    activePreviewId, clipTransitions, applyTransitionForActiveClip,
    selectedEffect, setSelectedEffect, selectedFilter, setSelectedFilter,
    activeTool, setActiveTool,
    /* tools panel props */
    velocitySpeed, setVelocitySpeed, motionBlurAmount, setMotionBlurAmount,
    shakeStrength, setShakeStrength, flashIntensity, setFlashIntensity,
    rgbSplitAmount, setRgbSplitAmount, smoothZoomAmount, setSmoothZoomAmount,
    filmGrainOpacity, setFilmGrainOpacity,
    overlayTextStylePreset, setOverlayTextStylePreset, getOverlayTextEffectForPreset,
    blurAmount, setBlurAmount, brightness, setBrightness, contrast, setContrast,
    saturation, setSaturation, slowMotionSpeed, setSlowMotionSpeed,
    glitchIntensity, setGlitchIntensity, animatedText, setAnimatedText,
    overlayText, setOverlayText, overlayFontId, setOverlayFontId,
    overlayFontSize, setOverlayFontSize, overlayColor, setOverlayColor,
    overlayPosX, setOverlayPosX, overlayPosY, setOverlayPosY,
    overlayBgEnabled, setOverlayBgEnabled, overlayBgColorHex, setOverlayBgColorHex,
    isTextPlacementMode, setIsTextPlacementMode,
    speedValue, setSpeedValue, activePreviewItem, getTrimRangeForItem,
    clipTrimRanges, setClipTrimRanges, rotationDegrees, setRotationDegrees,
    volumeLevel, setVolumeLevel, isMuted, setIsMuted,
    cropWidthPct, setCropWidthPct, cropHeightPct, setCropHeightPct,
    cropCenterX, setCropCenterX, cropCenterY, setCropCenterY,
    zoomToolAmount, setZoomToolAmount, keyframeMode, setKeyframeMode,
    keyframeAmount, setKeyframeAmount, videoRef,
    captions, setCaptions, currentCaption, setCurrentCaption,
    captionLanguage, setCaptionLanguage, captionStyle, setCaptionStyle,
    captionStylePreset, setCaptionStylePreset,
    isCaptionPlacementMode, setIsCaptionPlacementMode,
    handleAutoCaption, isAutoCapturing, autoCaptionStatus,
    /* smart features + tools grid */
    aiOptions, toggleOption, copyActiveClip, setExpandedSections,
    /* aspect ratio */
    aspectRatio, applyAspectRatio, setIsCustomFrameOpen,
}: any) => {
    const [leftTab, setLeftTab] = useState<'media' | 'titles' | 'transitions' | 'effects' | 'filters' | 'tools'>('transitions');

    const leftTabs = [
        { id: 'media',       icon: Film,    label: 'Media'       },
        { id: 'titles',      icon: Type,    label: 'Titles'      },
        { id: 'transitions', icon: Layers,  label: 'Trans.'      },
        { id: 'effects',     icon: Sparkle, label: 'Effects'     },
        { id: 'filters',     icon: Palette, label: 'Filters'     },
        { id: 'tools',       icon: Zap,     label: 'Tools'       },
    ] as const;

    const transitionItems = [
        { id: 'none',                    label: 'None',       icon: CircleOff,      color: '#94a3b8' },
        { id: 'fade-transition',         label: 'Fade',       icon: Droplets,       color: '#38bdf8' },
        { id: 'zoom-transition',         label: 'Zoom',       icon: ZoomIn,         color: '#a78bfa' },
        { id: 'blur-transition',         label: 'Blur',       icon: Wind,           color: '#c084fc' },
        { id: 'swipe-transition',        label: 'Swipe',      icon: MoveHorizontal, color: '#34d399' },
        { id: 'spin-transition',         label: 'Spin',       icon: RotateCw,       color: '#fb923c' },
        { id: 'whip-pan-transition',     label: 'Whip Pan',   icon: MoveRight,      color: '#f472b6' },
        { id: 'glitch-transition',       label: 'Glitch',     icon: ScanLine,       color: '#f87171' },
        { id: 'mask-transition',         label: 'Mask',       icon: Square,         color: '#facc15' },
        { id: 'flash-transition',        label: 'Flash',      icon: Zap,            color: '#fbbf24' },
        { id: 'camera-shake-transition', label: 'Shake',      icon: Vibrate,        color: '#60a5fa' },
        { id: 'match-cut-transition',    label: 'Match Cut',  icon: Scissors,       color: '#4ade80' },
        { id: 'speed-ramp-transition',   label: 'Speed Ramp', icon: Gauge,          color: '#e879f9' },
        { id: 'wipe-transition',         label: 'Wipe',       icon: ChevronRight,   color: '#22d3ee' },
        { id: 'dissolve-transition',     label: 'Dissolve',   icon: Droplets,       color: '#a3e635' },
    ];

    const effectItems = [
        { id: 'none',            label: 'No Effect',   icon: Ban,       color: '#94a3b8' },
        { id: 'fade-in',         label: 'Fade In',     icon: Sunrise,   color: '#fbbf24' },
        { id: 'velocity',        label: 'Velocity',    icon: Zap,       color: '#f59e0b' },
        { id: 'motion-blur',     label: 'Motion Blur', icon: Wind,      color: '#c084fc' },
        { id: 'shake',           label: 'Shake',       icon: Vibrate,   color: '#60a5fa' },
        { id: 'flash-effect',    label: 'Flash',       icon: Zap,       color: '#facc15' },
        { id: 'rgb-split',       label: 'RGB Split',   icon: Palette,   color: '#f472b6' },
        { id: 'film-grain',      label: 'Film Grain',  icon: Film,      color: '#a78bfa' },
        { id: 'soft-glow',       label: 'Soft Glow',   icon: Sparkles,  color: '#e879f9' },
        { id: 'old-tv',          label: 'Old TV',      icon: Tv,        color: '#34d399' },
        { id: 'slow-motion',     label: 'Slow Mo',     icon: Clock3,    color: '#38bdf8' },
        { id: 'smooth-zoom',     label: 'Smooth Zoom', icon: ZoomIn,    color: '#fb923c' },
        { id: 'glitch',          label: 'Glitch',      icon: ScanLine,  color: '#f87171' },
        { id: 'motion-tracking', label: 'Tracking',    icon: Crosshair, color: '#4ade80' },
    ];

    const filterItems = [
        { id: 'none',        label: 'No Filter',   icon: CircleOff,    color: '#94a3b8' },
        { id: 'cinematic',   label: 'Cinematic',   icon: Clapperboard, color: '#a78bfa' },
        { id: 'moody',       label: 'Moody',       icon: MoonStar,     color: '#6366f1' },
        { id: 'warm-tone',   label: 'Warm',        icon: Sun,          color: '#f59e0b' },
        { id: 'cool-tone',   label: 'Cool',        icon: Snowflake,    color: '#38bdf8' },
        { id: 'vintage',     label: 'Vintage',     icon: Clock3,       color: '#fb923c' },
        { id: 'black-white', label: 'B&W',         icon: Contrast,     color: '#94a3b8' },
        { id: 'teal-orange', label: 'Teal+Orange', icon: Palette,      color: '#2dd4bf' },
        { id: 'dreamy-glow', label: 'Dreamy',      icon: Sparkles,     color: '#e879f9' },
        { id: 'film-look',   label: 'Film Look',   icon: Film,         color: '#c084fc' },
        { id: 'vhs',         label: 'VHS',         icon: Tv,           color: '#4ade80' },
        { id: 'soft-skin',   label: 'Soft Skin',   icon: Smile,        color: '#f9a8d4' },
        { id: 'neon-glow',   label: 'Neon',        icon: Lightbulb,    color: '#facc15' },
        { id: 'hdr-pop',     label: 'HDR Pop',     icon: Aperture,     color: '#f87171' },
    ];

    const renderGrid = (
        items: { id: string; label: string; icon: any; color: string }[],
        activeId: string | undefined,
        onSelect: (id: string) => void,
        activeColor: string,
        activeDot: string,
    ) => (
        <div className="grid grid-cols-3 gap-2">
            {items.map((item) => {
                const isActive = activeId === item.id;
                const Icon = item.icon;
                return (
                    <button
                        key={item.id}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(item.id); }}
                        type="button"
                        title={item.label}
                        className={`relative flex flex-col items-center justify-center gap-2 h-[76px] rounded-xl border transition-all duration-200 group overflow-hidden ${
                            isActive
                                ? `border-opacity-60 scale-[1.02] ${activeColor}`
                                : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 hover:-translate-y-0.5'
                        }`}
                    >
                        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                            style={{ background: `radial-gradient(circle at 50% 40%, ${item.color}20 0%, transparent 70%)` }} />
                        <Icon size={19} className="relative z-10 transition-transform duration-200 group-hover:scale-110"
                            style={{ color: isActive ? '#fff' : item.color }} />
                        <span className={`relative z-10 text-[7.5px] font-bold uppercase tracking-wider text-center leading-tight px-1 line-clamp-2 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`}>
                            {item.label}
                        </span>
                        {isActive && <div className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${activeDot}`} />}
                    </button>
                );
            })}
        </div>
    );

    return (
        <div className="flex h-full w-full">
            {/* ── Narrow icon tab strip ── */}
            <div className="flex-none w-[68px] flex flex-col items-center gap-0.5 py-2 bg-[#07080f] border-r border-white/[0.05]">
                {leftTabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = leftTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setLeftTab(tab.id as any)}
                            title={tab.label}
                            className={`relative flex flex-col items-center justify-center gap-1 w-[56px] h-[54px] rounded-xl transition-all duration-200 group ${
                                isActive
                                    ? 'bg-teal-500/[0.12] text-teal-300'
                                    : 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.04]'
                            }`}
                        >
                            {isActive && (
                                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-teal-400 rounded-r-full" />
                            )}
                            <Icon className={`w-[15px] h-[15px] transition-colors ${isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                            <span className={`text-[7.5px] font-bold uppercase tracking-wide leading-none text-center ${isActive ? 'text-teal-300' : 'text-slate-600 group-hover:text-slate-400'}`}>
                                {tab.label}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* ── Content panel ── */}
            <div className="flex-1 flex flex-col min-w-0 bg-[#0b0d26]">
                {/* Panel header */}
                <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.05] shrink-0">
                    <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-200">
                        {leftTab === 'media'       && 'Media Library'}
                        {leftTab === 'titles'      && 'Titles & Text'}
                        {leftTab === 'transitions' && 'Transitions'}
                        {leftTab === 'effects'     && 'Visual Effects'}
                        {leftTab === 'filters'     && 'Color Filters'}
                        {leftTab === 'tools'       && 'Toolbox'}
                    </span>
                    {leftTab === 'transitions' && activePreviewId && (
                        <span className="text-[7.5px] font-bold text-teal-400 bg-teal-500/10 border border-teal-500/20 rounded px-1.5 py-0.5 truncate max-w-[110px]">
                            {clipTransitions[activePreviewId] || 'none'}
                        </span>
                    )}
                </div>

                {/* ── TRANSITIONS ── */}
                {leftTab === 'transitions' && (
                    <div className="flex-1 overflow-y-auto p-2.5 custom-scrollbar">
                        <div className={`mb-2.5 px-2.5 py-1.5 rounded-lg text-[7.5px] font-bold uppercase tracking-wider text-center border ${
                            activePreviewId
                                ? 'bg-teal-500/10 border-teal-500/20 text-teal-300'
                                : 'bg-white/[0.03] border-white/5 text-slate-500'
                        }`}>
                            {activePreviewId ? 'Clip selected — click to apply' : 'Select a clip from the timeline'}
                        </div>
                        {renderGrid(
                            transitionItems,
                            activePreviewId ? clipTransitions[activePreviewId] : undefined,
                            (id) => applyTransitionForActiveClip(id),
                            'bg-teal-500/15 border-teal-400/60 shadow-[0_0_14px_rgba(45,212,191,0.22)]',
                            'bg-teal-400',
                        )}
                    </div>
                )}

                {/* ── EFFECTS ── */}
                {leftTab === 'effects' && (
                    <div className="flex-1 overflow-y-auto p-2.5 custom-scrollbar">
                        {renderGrid(
                            effectItems,
                            selectedEffect,
                            setSelectedEffect,
                            'bg-purple-500/15 border-purple-400/60 shadow-[0_0_14px_rgba(168,85,247,0.22)]',
                            'bg-purple-400',
                        )}
                    </div>
                )}

                {/* ── FILTERS ── */}
                {leftTab === 'filters' && (
                    <div className="flex-1 overflow-y-auto p-2.5 custom-scrollbar">
                        {renderGrid(
                            filterItems,
                            selectedFilter,
                            setSelectedFilter,
                            'bg-pink-500/15 border-pink-400/60 shadow-[0_0_14px_rgba(236,72,153,0.22)]',
                            'bg-pink-400',
                        )}
                    </div>
                )}

                {/* ── MEDIA ── */}
                {leftTab === 'media' && (
                    <div className="flex-1 overflow-y-auto p-2.5 custom-scrollbar flex flex-col gap-3">
                        <div className="text-[7.5px] font-bold uppercase tracking-widest text-slate-500">Project Media</div>
                        <div className="flex-1 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-white/10 rounded-xl min-h-[120px]">
                            <Film className="w-8 h-8 text-slate-600" />
                            <span className="text-[8.5px] text-slate-500 font-bold text-center">Drag & drop media here<br /><span className="text-slate-600 font-normal">or use Add Video button</span></span>
                        </div>
                    </div>
                )}

                {/* ── TITLES ── */}
                {leftTab === 'titles' && (
                    <div className="flex-1 overflow-y-auto p-2.5 custom-scrollbar">
                        <div className="text-[7.5px] font-bold uppercase tracking-widest text-slate-500 mb-2">Text Styles</div>
                        <div className="grid grid-cols-2 gap-2">
                            {['Modern', 'Cinematic', 'Neon', 'Retro', 'Comic', 'Elegant'].map((style) => (
                                <button key={style} onClick={() => setActiveTool('text-tool')}
                                    className="flex items-center justify-center h-11 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 transition-all group">
                                    <span className="text-[8.5px] font-bold text-slate-400 group-hover:text-slate-200 uppercase tracking-wider">{style}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── TOOLS ── */}
                {leftTab === 'tools' && (
                    <div className="flex-1 overflow-y-auto p-2.5 space-y-3 custom-scrollbar">
                        {activeTool ? (
                            <div className="space-y-3">
                                <button onClick={() => setActiveTool(null)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-[8px] font-black uppercase tracking-wider text-slate-300 transition-all flex items-center gap-1 cursor-pointer">
                                    ← Back to Tools
                                </button>
                                <div className="p-2.5 bg-black/40 rounded-xl border border-white/5 shadow-inner">
                                    <ToolInspector
                                        velocitySpeed={velocitySpeed} setVelocitySpeed={setVelocitySpeed}
                                        motionBlurAmount={motionBlurAmount} setMotionBlurAmount={setMotionBlurAmount}
                                        shakeStrength={shakeStrength} setShakeStrength={setShakeStrength}
                                        flashIntensity={flashIntensity} setFlashIntensity={setFlashIntensity}
                                        rgbSplitAmount={rgbSplitAmount} setRgbSplitAmount={setRgbSplitAmount}
                                        smoothZoomAmount={smoothZoomAmount} setSmoothZoomAmount={setSmoothZoomAmount}
                                        filmGrainOpacity={filmGrainOpacity} setFilmGrainOpacity={setFilmGrainOpacity}
                                        overlayTextStylePreset={overlayTextStylePreset} setOverlayTextStylePreset={setOverlayTextStylePreset}
                                        getOverlayTextEffectForPreset={getOverlayTextEffectForPreset}
                                        activeTool={activeTool} setActiveTool={setActiveTool}
                                        selectedFilter={selectedFilter} setSelectedFilter={setSelectedFilter}
                                        selectedEffect={selectedEffect} setSelectedEffect={setSelectedEffect}
                                        blurAmount={blurAmount} setBlurAmount={setBlurAmount}
                                        brightness={brightness} setBrightness={setBrightness}
                                        contrast={contrast} setContrast={setContrast}
                                        saturation={saturation} setSaturation={setSaturation}
                                        slowMotionSpeed={slowMotionSpeed} setSlowMotionSpeed={setSlowMotionSpeed}
                                        glitchIntensity={glitchIntensity} setGlitchIntensity={setGlitchIntensity}
                                        animatedText={animatedText} setAnimatedText={setAnimatedText}
                                        overlayText={overlayText} setOverlayText={setOverlayText}
                                        overlayFontId={overlayFontId} setOverlayFontId={setOverlayFontId}
                                        overlayFontSize={overlayFontSize} setOverlayFontSize={setOverlayFontSize}
                                        overlayColor={overlayColor} setOverlayColor={setOverlayColor}
                                        overlayPosX={overlayPosX} setOverlayPosX={setOverlayPosX}
                                        overlayPosY={overlayPosY} setOverlayPosY={setOverlayPosY}
                                        overlayBgEnabled={overlayBgEnabled} setOverlayBgEnabled={setOverlayBgEnabled}
                                        overlayBgColorHex={overlayBgColorHex} setOverlayBgColorHex={setOverlayBgColorHex}
                                        isTextPlacementMode={isTextPlacementMode} setIsTextPlacementMode={setIsTextPlacementMode}
                                        clipTransitions={clipTransitions} applyTransitionForActiveClip={applyTransitionForActiveClip}
                                        speedValue={speedValue} setSpeedValue={setSpeedValue}
                                        activePreviewId={activePreviewId} activePreviewItem={activePreviewItem}
                                        getTrimRangeForItem={getTrimRangeForItem}
                                        clipTrimRanges={clipTrimRanges} setClipTrimRanges={setClipTrimRanges}
                                        rotationDegrees={rotationDegrees} setRotationDegrees={setRotationDegrees}
                                        volumeLevel={volumeLevel} setVolumeLevel={setVolumeLevel}
                                        isMuted={isMuted} setIsMuted={setIsMuted}
                                        cropWidthPct={cropWidthPct} setCropWidthPct={setCropWidthPct}
                                        cropHeightPct={cropHeightPct} setCropHeightPct={setCropHeightPct}
                                        cropCenterX={cropCenterX} setCropCenterX={setCropCenterX}
                                        cropCenterY={cropCenterY} setCropCenterY={setCropCenterY}
                                        zoomToolAmount={zoomToolAmount} setZoomToolAmount={setZoomToolAmount}
                                        keyframeMode={keyframeMode} setKeyframeMode={setKeyframeMode}
                                        keyframeAmount={keyframeAmount} setKeyframeAmount={setKeyframeAmount}
                                        videoRef={videoRef}
                                        captions={captions} setCaptions={setCaptions}
                                        currentCaption={currentCaption} setCurrentCaption={setCurrentCaption}
                                        captionLanguage={captionLanguage} setCaptionLanguage={setCaptionLanguage}
                                        captionStyle={captionStyle} setCaptionStyle={setCaptionStyle}
                                        captionStylePreset={captionStylePreset} setCaptionStylePreset={setCaptionStylePreset}
                                        isCaptionPlacementMode={isCaptionPlacementMode} setIsCaptionPlacementMode={setIsCaptionPlacementMode}
                                        handleAutoCaption={handleAutoCaption}
                                        isAutoCapturing={isAutoCapturing} autoCaptionStatus={autoCaptionStatus}
                                    />
                                </div>
                            </div>
                        ) : (
                            <>
                                <div>
                                    <span className="text-[7.5px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Smart Auto Features</span>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {[
                                            { id: 'subtitles', label: 'Subtitles', icon: Layers, color: 'text-fuchsia-400' },
                                            { id: 'autoCuts', label: 'Auto-Cuts', icon: Trash2, color: 'text-red-400' },
                                            { id: 'backgroundMusic', label: 'Music', icon: Music, color: 'text-amber-400' },
                                            { id: 'faceTracking', label: 'Tracking', icon: Monitor, color: 'text-emerald-400' },
                                        ].map((opt) => (
                                            <div key={opt.id} className="flex items-center justify-between p-1.5 rounded bg-white/[0.03] border border-white/5 hover:bg-white/5 transition-all">
                                                <div className="flex items-center gap-1.5">
                                                    <opt.icon className={`w-3 h-3 ${opt.color}`} />
                                                    <span className="text-[7.5px] font-bold text-slate-300">{opt.label}</span>
                                                </div>
                                                <Switch checked={aiOptions[opt.id]} onCheckedChange={() => toggleOption(opt.id)} className="scale-50 data-[state=checked]:bg-purple-500" />
                                            </div>
                                        ))}
                                    </div>
                                    <button 
                                        onClick={() => window.open('http://localhost:5173', '_blank')}
                                        className="mt-2 w-full flex items-center justify-center gap-2 p-2 rounded-lg bg-gradient-to-r from-teal-500/20 to-purple-500/20 border border-teal-500/30 hover:from-teal-500/30 hover:to-purple-500/30 transition-all text-slate-200 group"
                                    >
                                        <Wand2 className="w-4 h-4 text-teal-400 group-hover:scale-110 transition-transform" />
                                        <span className="text-[9px] font-bold uppercase tracking-widest text-teal-300">Open Command Agent</span>
                                    </button>
                                </div>
                                <div>
                                    <span className="text-[7.5px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Creative Quick Tools</span>
                                    <QuickToolsGrid QUICK_TOOLS={QUICK_TOOLS} activeTool={activeTool} setActiveTool={setActiveTool} copyActiveClip={copyActiveClip} setExpandedSections={setExpandedSections} />
                                </div>
                                <div>
                                    <span className="text-[7.5px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Canvas Format</span>
                                    <div className="grid grid-cols-1 gap-2">
                                        <AspectRatioCard label="YouTube" ratio="16:9" icon={MonitorPlay} description="Best for YouTube & Desktop" isSelected={aspectRatio.name === 'YouTube'} onClick={() => applyAspectRatio(16, 9, 'YouTube')} />
                                        <AspectRatioCard label="Instagram" ratio="9:16" icon={Smartphone} description="Reels, Shorts & TikTok" isSelected={aspectRatio.name === 'Instagram'} onClick={() => applyAspectRatio(9, 16, 'Instagram')} />
                                        <AspectRatioCard label="Square" ratio="1:1" icon={Square} description="Instagram Posts" isSelected={aspectRatio.name === 'Square'} onClick={() => applyAspectRatio(1, 1, 'Square')} />
                                        <AspectRatioCard label="Custom" ratio="Custom" icon={SlidersHorizontal} description={aspectRatio.name === 'Custom' ? `${aspectRatio.width} × ${aspectRatio.height}` : 'Width × Height'} isSelected={aspectRatio.name === 'Custom'} onClick={() => setIsCustomFrameOpen(true)} />
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
});

const QuickToolsGrid = memo(({ QUICK_TOOLS, activeTool, setActiveTool, copyActiveClip, setExpandedSections }: any) => (

    <div className="grid grid-cols-3 gap-2">
        {QUICK_TOOLS.map((tool: any, index: number) => {
            const isSelected = activeTool === tool.id;
            return (
                <button
                    key={index}
                    onClick={() => {
                        if (tool.id === 'copy') {
                            copyActiveClip();
                            return;
                        }
                        setActiveTool(tool.id);

                        // Auto expand the corresponding Inspector accordion group
                        if (['effects', 'transitions', 'filters'].includes(tool.id)) {
                            setExpandedSections((prev: any) => ({ ...prev, fx: true }));
                        } else if (['speed', 'trim'].includes(tool.id)) {
                            setExpandedSections((prev: any) => ({ ...prev, speed: true }));
                        } else if (['rotate', 'zoom', 'keyframe'].includes(tool.id)) {
                            setExpandedSections((prev: any) => ({ ...prev, transform: true }));
                        } else if (tool.id === 'crop') {
                            setExpandedSections((prev: any) => ({ ...prev, cropping: true }));
                        } else if (tool.id === 'volume') {
                            setExpandedSections((prev: any) => ({ ...prev, audio: true }));
                        } else if (tool.id === 'text-tool') {
                            setExpandedSections((prev: any) => ({ ...prev, text: true }));
                        }
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border transition-all active:scale-[0.98] group ${isSelected
                        ? 'bg-purple-500/20 border-purple-400 shadow-[0_0_10px_rgba(168, 85, 247,0.2)]'
                        : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/15'
                        }`}
                >
                    <tool.icon className={`w-4 h-4 ${tool.color} group-hover:scale-105 transition-transform`} />
                    <span className="text-[8px] font-bold text-slate-300 uppercase tracking-wider text-center line-clamp-1">{tool.label}</span>
                </button>
            );
        })}
    </div>
));

const ToolInspector = memo(({
    velocitySpeed,
    setVelocitySpeed,
    motionBlurAmount,
    setMotionBlurAmount,
    shakeStrength,
    setShakeStrength,
    flashIntensity,
    setFlashIntensity,
    rgbSplitAmount,
    setRgbSplitAmount,
    smoothZoomAmount,
    setSmoothZoomAmount,
    filmGrainOpacity,
    setFilmGrainOpacity,
    overlayTextStylePreset,
    setOverlayTextStylePreset,
    getOverlayTextEffectForPreset,
    activeTool,
    setActiveTool,
    selectedFilter,
    setSelectedFilter,
    selectedEffect,
    setSelectedEffect,
    blurAmount,
    setBlurAmount,
    brightness,
    setBrightness,
    contrast,
    setContrast,
    saturation,
    setSaturation,
    slowMotionSpeed,
    setSlowMotionSpeed,
    glitchIntensity,
    setGlitchIntensity,
    animatedText,
    setAnimatedText,
    overlayText,
    setOverlayText,
    overlayFontId,
    setOverlayFontId,
    overlayFontSize,
    setOverlayFontSize,
    overlayColor,
    setOverlayColor,
    overlayPosX,
    setOverlayPosX,
    overlayPosY,
    setOverlayPosY,
    overlayBgEnabled,
    setOverlayBgEnabled,
    overlayBgColorHex,
    setOverlayBgColorHex,
    isTextPlacementMode,
    setIsTextPlacementMode,
    clipTransitions,
    applyTransitionForActiveClip,
    speedValue,
    setSpeedValue,
    activePreviewId,
    activePreviewItem,
    getTrimRangeForItem,
    clipTrimRanges,
    setClipTrimRanges,
    rotationDegrees,
    setRotationDegrees,
    volumeLevel,
    setVolumeLevel,
    isMuted,
    setIsMuted,
    cropWidthPct,
    setCropWidthPct,
    cropHeightPct,
    setCropHeightPct,
    cropCenterX,
    setCropCenterX,
    cropCenterY,
    setCropCenterY,
    zoomToolAmount,
    setZoomToolAmount,
    keyframeMode,
    setKeyframeMode,
    keyframeAmount,
    setKeyframeAmount,
    videoRef,
    captions,
    setCaptions,
    currentCaption,
    setCurrentCaption,
    captionLanguage,
    setCaptionLanguage,
    captionStyle,
    setCaptionStyle,
    captionStylePreset,
    setCaptionStylePreset,
    isCaptionPlacementMode,
    setIsCaptionPlacementMode,
    handleAutoCaption,
    isAutoCapturing,
    autoCaptionStatus
}: any) => {
    const [captionTab, setCaptionTab] = useState<'list' | 'style'>('list');
    const [newCaptionText, setNewCaptionText] = useState('');
    const [newCaptionStart, setNewCaptionStart] = useState(0);
    const [newCaptionEnd, setNewCaptionEnd] = useState(3);

    switch (activeTool) {
        case 'filters':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Filters</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Color Presets</span>
                    </div>
                    <div className="grid grid-cols-3 gap-[16px] max-h-[350px] overflow-y-auto pr-2 pb-4 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gradient-to-b [&::-webkit-scrollbar-thumb]:from-[#7C3AED] [&::-webkit-scrollbar-thumb]:to-[#A855F7] [&::-webkit-scrollbar-thumb]:rounded-full">
                        {[
                            { id: 'none', label: 'No Filter', icon: CircleOff },
                            { id: 'cinematic', label: 'Cinematic', icon: Clapperboard },
                            { id: 'moody', label: 'Moody', icon: MoonStar },
                            { id: 'warm-tone', label: 'Warm Tone', icon: Sun },
                            { id: 'cool-tone', label: 'Cool Tone', icon: Snowflake },
                            { id: 'vintage', label: 'Vintage', icon: Clock3 },
                            { id: 'black-white', label: 'Black & White', icon: Contrast },
                            { id: 'teal-orange', label: 'Teal & Orange', icon: Palette },
                            { id: 'dreamy-glow', label: 'Dreamy Glow', icon: Sparkles },
                            { id: 'film-look', label: 'Film Look', icon: Film },
                            { id: 'vhs', label: 'VHS', icon: Tv },
                            { id: 'soft-skin', label: 'Soft Skin', icon: Smile },
                            { id: 'neon-glow', label: 'Neon Glow', icon: Lightbulb },
                            { id: 'hdr-pop', label: 'HDR Pop', icon: Aperture },
                        ].map((f) => (
                            <button
                                key={f.id}
                                onClick={() => setSelectedFilter(f.id as any)}
                                type="button"
                                className={`flex flex-col items-center justify-center w-full h-[95px] rounded-[20px] backdrop-blur-[20px] transition-all duration-300 group ${selectedFilter === f.id
                                    ? 'bg-gradient-to-b from-[rgba(168,85,247,0.18)] to-[rgba(124,58,237,0.08)] border border-[#A855F7] shadow-[0_0_25px_rgba(168,85,247,0.35)] scale-[1.03]'
                                    : 'bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.08)] shadow-[0_10px_30px_rgba(0,0,0,0.25)] hover:-translate-y-[4px] hover:scale-[1.04] hover:border-[#A855F7] hover:shadow-[0_0_15px_rgba(168,85,247,0.2)] cursor-pointer'
                                    }`}
                            >
                                <f.icon
                                    size={28}
                                    strokeWidth={2.2}
                                    className={`transition-colors duration-300 ${selectedFilter === f.id ? 'text-[#FFD84D]' : 'text-[#B794F4] group-hover:drop-shadow-[0_0_8px_rgba(183,148,244,0.8)]'
                                        }`}
                                />
                                <span className={`mt-[12px] text-[8px] sm:text-[9px] font-bold uppercase tracking-widest text-center leading-tight px-2 line-clamp-2 ${selectedFilter === f.id ? 'text-white' : 'text-white/90'
                                    }`}>
                                    {f.label}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            );
        case 'effects':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Effects</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Visual FX</span>
                    </div>
                    <div className="grid grid-cols-3 gap-[16px] max-h-[350px] overflow-y-auto pr-2 pb-4 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gradient-to-b [&::-webkit-scrollbar-thumb]:from-[#7C3AED] [&::-webkit-scrollbar-thumb]:to-[#A855F7] [&::-webkit-scrollbar-thumb]:rounded-full">
                        {[
                            { id: 'none', label: 'No Effect', icon: Ban },
                            { id: 'fade-in', label: 'Fade In', icon: Sunrise },
                            { id: 'velocity', label: 'Velocity Edit', icon: Zap },
                            { id: 'motion-blur', label: 'Motion Blur', icon: Wind },
                            { id: 'shake', label: 'Shake', icon: Vibrate },
                            { id: 'flash-effect', label: 'Flash Transition', icon: Flashlight },
                            { id: 'rgb-split', label: 'RGB Split', icon: Palette },
                            { id: 'film-grain', label: 'Film Grain', icon: Film },
                            { id: 'soft-glow', label: 'Soft Glow', icon: Sparkles },
                            { id: 'old-tv', label: 'Old TV', icon: Tv },
                            { id: 'slow-motion', label: 'Slow Motion', icon: Clock3 },
                            { id: 'smooth-zoom', label: 'Smooth Zoom', icon: ZoomIn },
                            { id: 'glitch', label: 'Glitch', icon: ScanLine },
                            { id: 'motion-tracking', label: 'Motion Tracking', icon: Crosshair },
                        ].map((eff) => (
                            <button
                                key={eff.id}
                                onClick={() => setSelectedEffect(eff.id as any)}
                                type="button"
                                className={`flex flex-col items-center justify-center w-full h-[95px] rounded-[20px] backdrop-blur-[20px] transition-all duration-300 group ${selectedEffect === eff.id
                                    ? 'bg-gradient-to-b from-[rgba(168,85,247,0.18)] to-[rgba(124,58,237,0.08)] border border-[#A855F7] shadow-[0_0_25px_rgba(168,85,247,0.35)] scale-[1.03]'
                                    : 'bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.08)] shadow-[0_10px_30px_rgba(0,0,0,0.25)] hover:-translate-y-[4px] hover:scale-[1.04] hover:border-[#A855F7] hover:shadow-[0_0_15px_rgba(168,85,247,0.2)] cursor-pointer'
                                    }`}
                            >
                                <eff.icon
                                    size={28}
                                    strokeWidth={2.2}
                                    className={`transition-colors duration-300 ${selectedEffect === eff.id ? 'text-[#FFD84D]' : 'text-[#B794F4] group-hover:drop-shadow-[0_0_8px_rgba(183,148,244,0.8)]'
                                        }`}
                                />
                                <span className={`mt-[12px] text-[8px] sm:text-[9px] font-bold uppercase tracking-widest text-center leading-tight px-2 line-clamp-2 ${selectedEffect === eff.id ? 'text-white' : 'text-white/90'
                                    }`}>
                                    {eff.label}
                                </span>
                            </button>
                        ))}
                    </div>

                    {selectedEffect === 'blur' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Blur Amount</span>
                                <span>{blurAmount}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={30}
                                value={blurAmount}
                                onChange={(e) => setBlurAmount(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'color-correction' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-2.5">
                            <div>
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                    <span>Brightness</span>
                                    <span>{brightness.toFixed(1)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0.1}
                                    max={3}
                                    step={0.1}
                                    value={brightness}
                                    onChange={(e) => setBrightness(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                            <div>
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                    <span>Contrast</span>
                                    <span>{contrast.toFixed(1)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0.1}
                                    max={3}
                                    step={0.1}
                                    value={contrast}
                                    onChange={(e) => setContrast(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                            <div>
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                    <span>Saturation</span>
                                    <span>{saturation.toFixed(1)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={3}
                                    step={0.1}
                                    value={saturation}
                                    onChange={(e) => setSaturation(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                        </div>
                    )}

                    {selectedEffect === 'slow-motion' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Speed</span>
                                <span>{slowMotionSpeed.toFixed(2)}x</span>
                            </div>
                            <input
                                type="range"
                                min={0.1}
                                max={1}
                                step={0.1}
                                value={slowMotionSpeed}
                                onChange={(e) => setSlowMotionSpeed(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'glitch' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Glitch Intensity</span>
                                <span>{glitchIntensity.toFixed(1)}</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={3}
                                step={0.5}
                                value={glitchIntensity}
                                onChange={(e) => setGlitchIntensity(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'velocity' && (() => {
                        const safeVelocitySpeed = typeof velocitySpeed === 'number' ? velocitySpeed : 1.5;
                        return (
                            <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                    <span>Velocity Ramp</span>
                                    <span>{safeVelocitySpeed.toFixed(2)}x</span>
                                </div>
                                <input
                                    type="range"
                                    min={0.5}
                                    max={3}
                                    step={0.05}
                                    value={safeVelocitySpeed}
                                    onChange={(e) => setVelocitySpeed(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                        );
                    })()}

                    {selectedEffect === 'motion-blur' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Motion Blur</span>
                                <span>{motionBlurAmount.toFixed(0)}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={12}
                                step={1}
                                value={motionBlurAmount}
                                onChange={(e) => setMotionBlurAmount(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'shake' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Shake Strength</span>
                                <span>{shakeStrength.toFixed(1)}</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={4}
                                step={0.1}
                                value={shakeStrength}
                                onChange={(e) => setShakeStrength(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'flash-effect' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Flash Strength</span>
                                <span>{flashIntensity.toFixed(2)}</span>
                            </div>
                            <input
                                type="range"
                                min={0.1}
                                max={1}
                                step={0.05}
                                value={flashIntensity}
                                onChange={(e) => setFlashIntensity(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'rgb-split' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>RGB Split</span>
                                <span>{rgbSplitAmount.toFixed(0)}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={28}
                                step={1}
                                value={rgbSplitAmount}
                                onChange={(e) => setRgbSplitAmount(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'smooth-zoom' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Smooth Zoom</span>
                                <span>{(smoothZoomAmount * 100).toFixed(0)}%</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={0.7}
                                step={0.05}
                                value={smoothZoomAmount}
                                onChange={(e) => setSmoothZoomAmount(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {selectedEffect === 'film-grain' && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                                <span>Grain Opacity</span>
                                <span>{filmGrainOpacity.toFixed(2)}</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={filmGrainOpacity}
                                onChange={(e) => setFilmGrainOpacity(Number(e.target.value))}
                                className="w-full accent-purple-400"
                            />
                        </div>
                    )}

                    {/* Settings inputs for text effects removed */}
                </div>
            );
        case 'transitions':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Transitions</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Cuts</span>
                    </div>
                    <div className="rounded border border-white/5 bg-white/[0.02] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-slate-400 text-center">
                        {activePreviewId
                            ? `Clip: ${activePreviewId.slice(0, 8)} • ${clipTransitions[activePreviewId] || 'none'}`
                            : 'Select clip from Timeline first'}
                    </div>
                    <div className="grid grid-cols-3 gap-[16px] max-h-[350px] overflow-y-auto pr-2 pb-4 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gradient-to-b [&::-webkit-scrollbar-thumb]:from-[#7C3AED] [&::-webkit-scrollbar-thumb]:to-[#A855F7] [&::-webkit-scrollbar-thumb]:rounded-full">
                        {[
                            { id: 'fade-transition', label: 'Fade Transition', icon: Droplets },
                            { id: 'zoom-transition', label: 'Zoom Transition', icon: ZoomIn },
                            { id: 'blur-transition', label: 'Blur Transition', icon: Wind },
                            { id: 'swipe-transition', label: 'Swipe Transition', icon: MoveHorizontal },
                            { id: 'spin-transition', label: 'Spin Transition', icon: RotateCw },
                            { id: 'whip-pan-transition', label: 'Whip Pan Transition', icon: MoveRight },
                            { id: 'glitch-transition', label: 'Glitch Transition', icon: ScanLine },
                            { id: 'mask-transition', label: 'Mask Transition', icon: Square },
                            { id: 'flash-transition', label: 'Flash Transition', icon: Zap },
                            { id: 'camera-shake-transition', label: 'Camera Shake Transition', icon: Vibrate },
                            { id: 'match-cut-transition', label: 'Match Cut Transition', icon: Scissors },
                            { id: 'speed-ramp-transition', label: 'Speed Ramp Transition', icon: Gauge },
                        ].map((tr) => (
                            <button
                                key={tr.id}
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    applyTransitionForActiveClip(tr.id as any);
                                }}
                                type="button"
                                className={`flex flex-col items-center justify-center w-full h-[95px] rounded-[20px] backdrop-blur-[20px] transition-all duration-300 group ${activePreviewId && clipTransitions[activePreviewId] === tr.id
                                    ? 'bg-gradient-to-b from-[rgba(168,85,247,0.18)] to-[rgba(124,58,237,0.08)] border border-[#A855F7] shadow-[0_0_25px_rgba(168,85,247,0.35)] scale-[1.03]'
                                    : 'bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.08)] shadow-[0_10px_30px_rgba(0,0,0,0.25)] hover:-translate-y-[4px] hover:scale-[1.04] hover:border-[#A855F7] hover:shadow-[0_0_15px_rgba(168,85,247,0.2)] cursor-pointer'
                                    }`}
                            >
                                <tr.icon
                                    size={28}
                                    strokeWidth={2.2}
                                    className={`transition-colors duration-300 ${activePreviewId && clipTransitions[activePreviewId] === tr.id ? 'text-[#FFD84D]' : 'text-[#B794F4] group-hover:drop-shadow-[0_0_8px_rgba(183,148,244,0.8)]'
                                        }`}
                                />
                                <span className={`mt-[12px] text-[8px] sm:text-[9px] font-bold uppercase tracking-widest text-center leading-tight px-2 line-clamp-2 ${activePreviewId && clipTransitions[activePreviewId] === tr.id ? 'text-white' : 'text-white/90'
                                    }`}>
                                    {tr.label}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            );
        case 'speed':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Speed Change</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Rate</span>
                    </div>
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                            <span>Speed</span>
                            <span>{speedValue.toFixed(2)}x</span>
                        </div>
                        <input
                            type="range"
                            min={0.25}
                            max={2}
                            step={0.05}
                            value={speedValue}
                            onChange={(e) => setSpeedValue(Number(e.target.value))}
                            className="w-full accent-purple-400"
                        />
                        <div className="flex gap-1">
                            {[0.5, 1, 1.25, 1.5, 2].map((preset) => (
                                <button
                                    key={preset}
                                    onClick={() => setSpeedValue(preset)}
                                    className={`flex-1 py-1 rounded text-[8px] font-black uppercase border transition-colors ${Math.abs(speedValue - preset) < 0.001 ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                >
                                    {preset}x
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            );
        case 'trim':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Trim Clip</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Cut</span>
                    </div>
                    {activePreviewItem?.type === 'video' ? (
                        <div className="space-y-3">
                            <div className="text-[8px] font-bold uppercase tracking-widest text-slate-400">
                                Duration: {activePreviewItem.duration.toFixed(2)}s
                            </div>
                            <div>
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                    <span>Start</span>
                                    <span>{getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration).start.toFixed(2)}s</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={Math.max(0, activePreviewItem.duration - 0.01)}
                                    step={0.01}
                                    value={getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration).start}
                                    onChange={(e) => {
                                        const nextStart = Number(e.target.value);
                                        const current = getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration);
                                        const safeEnd = Math.max(nextStart + 0.01, current.end);
                                        setClipTrimRanges((prev: any) => ({
                                            ...prev,
                                            [activePreviewItem.id]: {
                                                start: nextStart,
                                                end: Math.min(activePreviewItem.duration, safeEnd),
                                            },
                                        }));
                                        if (videoRef.current) {
                                            videoRef.current.currentTime = nextStart;
                                        }
                                    }}
                                    className="w-full accent-purple-400"
                                />
                            </div>

                            <div>
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                    <span>End</span>
                                    <span>{getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration).end.toFixed(2)}s</span>
                                </div>
                                <input
                                    type="range"
                                    min={0.01}
                                    max={activePreviewItem.duration}
                                    step={0.01}
                                    value={getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration).end}
                                    onChange={(e) => {
                                        const nextEnd = Number(e.target.value);
                                        const current = getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration);
                                        setClipTrimRanges((prev: any) => ({
                                            ...prev,
                                            [activePreviewItem.id]: {
                                                start: current.start,
                                                end: Math.max(current.start + 0.01, nextEnd),
                                            },
                                        }));
                                    }}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                            <button
                                onClick={() => {
                                    if (activePreviewItem) {
                                        setClipTrimRanges((prev: any) => ({
                                            ...prev,
                                            [activePreviewItem.id]: { start: 0, end: activePreviewItem.duration },
                                        }));
                                    }
                                }}
                                className="w-full py-1.5 rounded bg-white/5 border border-white/10 text-slate-300 text-[8px] font-black uppercase hover:bg-white/10"
                            >
                                Reset Trim
                            </button>
                        </div>
                    ) : (
                        <div className="py-3 text-center text-[8px] font-bold uppercase tracking-widest text-slate-500">
                            Select a video clip
                        </div>
                    )}
                </div>
            );
        case 'rotate':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Rotation</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Angle</span>
                    </div>
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                            <span>Degrees</span>
                            <span>{rotationDegrees}°</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                            {[0, 90, 180, 270].map((deg) => (
                                <button
                                    key={deg}
                                    onClick={() => setRotationDegrees(deg)}
                                    className={`py-1.5 rounded text-[8px] font-black uppercase border transition-colors ${rotationDegrees === deg ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                >
                                    {deg}°
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            );
        case 'volume':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Volume</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Audio Level</span>
                    </div>
                    <div className="space-y-2.5">
                        <button
                            onClick={() => setIsMuted((prev: any) => !prev)}
                            className={`w-full py-2 rounded-lg text-[8px] font-black uppercase border transition-colors ${isMuted ? 'bg-red-500/20 text-red-300 border-red-500/40' : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/15'}`}
                        >
                            {isMuted ? 'Unmute' : 'Mute'}
                        </button>
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                            <span>Volume</span>
                            <span>{Math.round(volumeLevel * 100)}%</span>
                        </div>
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={volumeLevel}
                            onChange={(e) => {
                                const next = Number(e.target.value);
                                setVolumeLevel(next);
                                if (next > 0 && isMuted) {
                                    setIsMuted(false);
                                }
                            }}
                            className="w-full accent-purple-400"
                        />
                    </div>
                </div>
            );
        case 'crop':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Cropping</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Dimensions</span>
                    </div>
                    <div className="space-y-2">
                        <div>
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                <span>Width</span>
                                <span>{Math.round(cropWidthPct)}%</span>
                            </div>
                            <input type="range" min={30} max={100} step={1} value={cropWidthPct} onChange={(e) => setCropWidthPct(Number(e.target.value))} className="w-full accent-purple-400 font-sans" />
                        </div>
                        <div>
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                <span>Height</span>
                                <span>{Math.round(cropHeightPct)}%</span>
                            </div>
                            <input type="range" min={30} max={100} step={1} value={cropHeightPct} onChange={(e) => setCropHeightPct(Number(e.target.value))} className="w-full accent-purple-400" />
                        </div>
                        <div>
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                <span>Center X</span>
                                <span>{Math.round(cropCenterX)}%</span>
                            </div>
                            <input type="range" min={0} max={100} step={1} value={cropCenterX} onChange={(e) => setCropCenterX(Number(e.target.value))} className="w-full accent-purple-400" />
                        </div>
                        <div>
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                <span>Center Y</span>
                                <span>{Math.round(cropCenterY)}%</span>
                            </div>
                            <input type="range" min={0} max={100} step={1} value={cropCenterY} onChange={(e) => setCropCenterY(Number(e.target.value))} className="w-full accent-purple-400" />
                        </div>
                        <button
                            onClick={() => {
                                setCropWidthPct(100);
                                setCropHeightPct(100);
                                setCropCenterX(50);
                                setCropCenterY(50);
                            }}
                            className="w-full py-1.5 rounded bg-white/5 border border-white/10 text-slate-300 text-[8px] font-black uppercase hover:bg-white/10"
                        >
                            Reset Crop
                        </button>
                    </div>
                </div>
            );
        case 'zoom':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Zoom</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Scale</span>
                    </div>
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300">
                            <span>Zoom Factor</span>
                            <span>{zoomToolAmount.toFixed(2)}x</span>
                        </div>
                        <input
                            type="range"
                            min={1}
                            max={2.5}
                            step={0.05}
                            value={zoomToolAmount}
                            onChange={(e) => setZoomToolAmount(Number(e.target.value))}
                            className="w-full accent-purple-400"
                        />
                        <button
                            onClick={() => setZoomToolAmount(1)}
                            className="w-full py-1.5 rounded bg-white/5 border border-white/10 text-slate-300 text-[8px] font-black uppercase hover:bg-white/10"
                        >
                            Reset Zoom
                        </button>
                    </div>
                </div>
            );
        case 'keyframe':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Keyframe</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Animation</span>
                    </div>
                    <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-1">
                            {[
                                { id: 'none', label: 'None' },
                                { id: 'zoom-in', label: 'Zoom In' },
                                { id: 'zoom-out', label: 'Zoom Out' },
                                { id: 'pulse', label: 'Pulse' },
                            ].map((preset) => (
                                <button
                                    key={preset.id}
                                    onClick={() => setKeyframeMode(preset.id as any)}
                                    className={`py-1.5 rounded text-[8px] font-black uppercase border transition-colors ${keyframeMode === preset.id ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                        <div>
                            <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-300 mb-0.5">
                                <span>Strength</span>
                                <span>{keyframeAmount.toFixed(2)}x</span>
                            </div>
                            <input
                                type="range"
                                min={1.05}
                                max={1.8}
                                step={0.05}
                                value={keyframeAmount}
                                onChange={(e) => setKeyframeAmount(Number(e.target.value))}
                                className="w-full accent-purple-400"
                                disabled={keyframeMode === 'none'}
                            />
                        </div>
                    </div>
                </div>
            );
        case 'text-tool':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Text overlay</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Titles</span>
                    </div>
                    <div className="space-y-2">
                        <div>
                            <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Content</label>
                            <Textarea
                                value={overlayText}
                                onChange={(e) => {
                                    setOverlayText(e.target.value);
                                    setAnimatedText(e.target.value);
                                }}
                                placeholder="Overlay text"
                                className="mt-0.5 bg-black/30 border-white/10 text-white text-[11px] min-h-[44px]"
                            />
                        </div>
                        <div>
                            <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Font</label>
                            <div className="mt-0.5 grid grid-cols-2 gap-1 max-h-24 overflow-y-auto custom-scrollbar pr-0.5">
                                {textFontOptions.map((font) => (
                                    <button
                                        key={font.id}
                                        onClick={() => setOverlayFontId(font.id)}
                                        className={`px-2 py-1 rounded text-left text-[8px] font-bold uppercase border transition-colors ${overlayFontId === font.id ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                        style={{ fontFamily: font.family }}
                                    >
                                        {font.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Text Style</label>
                            <div className="grid grid-cols-2 gap-1 max-h-40 overflow-y-auto custom-scrollbar pr-0.5">
                                {[
                                    { id: 'cinematic-title', label: 'Cinematic Title' },
                                    { id: 'animated-captions', label: 'Animated Captions' },
                                    { id: 'kinetic-typography', label: 'Kinetic Typography' },
                                    { id: 'neon-glow-text', label: 'Neon Glow Text' },
                                    { id: 'glitch-text', label: 'Glitch Text' },
                                    { id: 'typewriter-text', label: 'Typewriter Text' },
                                    { id: 'bold-hype-text', label: 'Bold Hype Text' },
                                    { id: 'lyrics-text', label: 'Lyrics Text' },
                                    { id: 'minimal-clean-text', label: 'Minimal Clean Text' },
                                    { id: '3d-text', label: '3D Text' },
                                    { id: 'subtitle-style-text', label: 'Subtitle Style Text' },
                                    { id: 'motion-tracking-text', label: 'Motion Tracking Text' },
                                ].map((style) => (
                                    <button
                                        key={style.id}
                                        onClick={() => {
                                            setOverlayTextStylePreset(style.id);
                                            setSelectedEffect(getOverlayTextEffectForPreset(style.id));
                                            if (style.id === 'animated-captions') {
                                                setAnimatedText(overlayText);
                                            }
                                        }}
                                        className={`px-2 py-2 rounded-lg text-left text-[8px] font-bold uppercase tracking-wider transition-colors ${overlayTextStylePreset === style.id ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40' : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'}`}
                                    >
                                        {style.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Size</label>
                                <input
                                    type="range"
                                    min={18}
                                    max={96}
                                    value={overlayFontSize}
                                    onChange={(e) => setOverlayFontSize(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Color</label>
                                <input
                                    type="color"
                                    value={overlayColor}
                                    onChange={(e) => setOverlayColor(e.target.value)}
                                    className="w-full h-6 rounded bg-transparent border border-white/10 cursor-pointer"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-0.5">Background</label>
                                <button
                                    type="button"
                                    onClick={() => setOverlayBgEnabled(!overlayBgEnabled)}
                                    className={`w-full py-1.5 rounded text-[8px] font-black uppercase border transition-all ${overlayBgEnabled ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 ring-2 ring-purple-500/30' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                >
                                    {overlayBgEnabled ? 'ON' : 'OFF'}
                                </button>
                            </div>
                            {overlayBgEnabled && (
                                <div>
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">BG Color</label>
                                    <input
                                        type="color"
                                        value={overlayBgColorHex}
                                        onChange={(e) => setOverlayBgColorHex(e.target.value)}
                                        className="w-full h-6 rounded bg-transparent border border-white/10 cursor-pointer"
                                    />
                                </div>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Position X</label>
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={overlayPosX}
                                    onChange={(e) => setOverlayPosX(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Position Y</label>
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={overlayPosY}
                                    onChange={(e) => setOverlayPosY(Number(e.target.value))}
                                    className="w-full accent-purple-400"
                                />
                            </div>
                        </div>
                        <button
                            onClick={() => setIsTextPlacementMode(!isTextPlacementMode)}
                            className={`w-full py-1.5 rounded text-[8px] font-black uppercase border transition-colors ${isTextPlacementMode ? 'bg-purple-500 text-[#0B1020] border-purple-400' : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/15'}`}
                        >
                            {isTextPlacementMode ? 'Click Preview' : 'Place on Preview'}
                        </button>
                        <button
                            onClick={() => {
                                setOverlayText('');
                                setAnimatedText('');
                                setIsTextPlacementMode(false);
                            }}
                            className="w-full py-1.5 rounded bg-red-500/15 border border-red-500/40 text-red-300 text-[8px] font-black uppercase hover:bg-red-500/25"
                        >
                            Delete Text
                        </button>
                    </div>
                </div>
            );
        case 'captions':
            return (
                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">Captions</span>
                        <span className="text-[8px] text-slate-500 font-bold uppercase">Multilingual</span>
                    </div>

                    {/* Language Selector */}
                    <div>
                        <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Language</label>
                        <select
                            value={captionLanguage}
                            onChange={(e) => setCaptionLanguage(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded bg-black/30 border border-white/10 text-white text-[9px] focus:outline-none focus:border-purple-500/50 font-bold"
                        >
                            {CAPTION_LANGUAGES.map((lang) => (
                                <option key={lang.id} value={lang.id}>
                                    {lang.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Tab switcher */}
                    <div className="flex gap-0.5 bg-black/40 p-0.5 rounded-lg border border-white/5">
                        <button
                            onClick={() => setCaptionTab('list')}
                            className={`flex-1 py-1 rounded text-[8px] font-black uppercase tracking-wider transition-all ${captionTab === 'list' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'text-slate-500 hover:text-slate-300 border border-transparent'}`}
                        >
                            List
                        </button>
                        <button
                            onClick={() => setCaptionTab('style')}
                            className={`flex-1 py-1 rounded text-[8px] font-black uppercase tracking-wider transition-all ${captionTab === 'style' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'text-slate-500 hover:text-slate-300 border border-transparent'}`}
                        >
                            Style
                        </button>
                    </div>

                    {captionTab === 'list' ? (
                        <div className="space-y-2">
                            {/* Caption list */}
                            <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar pr-0.5">
                                {captions.filter((cap: any) => !cap.clipId || cap.clipId === activePreviewId).length === 0 ? (
                                    <div className="py-3 text-center text-[8px] font-bold uppercase tracking-widest text-slate-600">No captions yet</div>
                                ) : (
                                    captions
                                        .filter((cap: any) => !cap.clipId || cap.clipId === activePreviewId)
                                        .map((cap: any) => (
                                            <div
                                                key={cap.id}
                                                onClick={() => setCurrentCaption(cap)}
                                                className={`flex items-start gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer transition-all group ${currentCaption?.id === cap.id
                                                    ? 'bg-fuchsia-500/20 border-fuchsia-400 shadow-[inset_0_0_8px_rgba(20,184,166,0.1)]'
                                                    : 'bg-white/5 border-white/5 hover:border-white/10'
                                                    }`}
                                            >
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-[9px] font-bold text-slate-200 truncate">{cap.text}</div>
                                                    <div className="text-[7px] text-slate-500 font-mono mt-0.5">{cap.startTime.toFixed(1)}s → {cap.endTime.toFixed(1)}s</div>
                                                </div>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setCaptions((prev: any) => prev.filter((c: any) => c.id !== cap.id));
                                                        if (currentCaption?.id === cap.id) {
                                                            setCurrentCaption(null);
                                                        }
                                                    }}
                                                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-red-400 hover:bg-red-500/20 transition-all flex-shrink-0 mt-0.5"
                                                >
                                                    <X className="w-2.5 h-2.5" />
                                                </button>
                                            </div>
                                        ))
                                )}
                            </div>

                            {/* Add caption form */}
                            <div className="space-y-1.5 p-2.5 rounded-lg bg-white/5 border border-white/10">
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Caption Text</label>
                                <input
                                    value={newCaptionText}
                                    onChange={(e) => setNewCaptionText(e.target.value)}
                                    placeholder="Enter caption..."
                                    className="w-full px-2.5 py-1.5 rounded bg-black/30 border border-white/10 text-white text-[10px] focus:outline-none focus:border-purple-500/50 placeholder:text-slate-600"
                                />
                                <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <label className="text-[7px] font-bold uppercase text-slate-500 block mb-0.5">Start (sec)</label>
                                        <input
                                            type="number"
                                            value={newCaptionStart}
                                            onChange={(e) => setNewCaptionStart(Number(e.target.value))}
                                            step={0.1}
                                            min={0}
                                            className="w-full px-2 py-1 rounded bg-black/30 border border-white/10 text-white text-[10px] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[7px] font-bold uppercase text-slate-500 block mb-0.5">End (sec)</label>
                                        <input
                                            type="number"
                                            value={newCaptionEnd}
                                            onChange={(e) => setNewCaptionEnd(Number(e.target.value))}
                                            step={0.1}
                                            min={0}
                                            className="w-full px-2 py-1 rounded bg-black/30 border border-white/10 text-white text-[10px] focus:outline-none"
                                        />
                                    </div>
                                </div>
                                <button
                                    onClick={() => {
                                        if (!newCaptionText.trim()) return;
                                        setCaptions((prev: any) => [...prev, {
                                            id: Math.random().toString(36).substr(2, 9),
                                            text: newCaptionText.trim(),
                                            startTime: newCaptionStart,
                                            endTime: Math.max(newCaptionStart + 0.1, newCaptionEnd),
                                            clipId: activePreviewId,
                                        }]);
                                        setNewCaptionText('');
                                        setNewCaptionStart(0);
                                        setNewCaptionEnd(3);
                                    }}
                                    className="w-full py-1.5 rounded-lg bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[8px] font-black uppercase hover:bg-purple-500/30 transition-all"
                                >
                                    + Add Caption
                                </button>
                            </div>

                            {/* Auto-caption via Gemini */}
                            {autoCaptionStatus ? (
                                <div className="px-2 py-1.5 rounded-lg bg-black/30 border border-white/10 text-[8px] font-bold text-slate-300 text-center leading-relaxed">
                                    {autoCaptionStatus}
                                </div>
                            ) : null}
                            <button
                                onClick={handleAutoCaption}
                                disabled={isAutoCapturing}
                                className={`w-full py-2 rounded-lg text-[8px] font-black uppercase flex items-center justify-center gap-1.5 transition-all ${isAutoCapturing
                                    ? 'bg-red-500/20 border border-red-500/40 text-red-300 animate-pulse cursor-not-allowed'
                                    : 'bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 hover:bg-fuchsia-500/25'
                                    }`}
                            >
                                {isAutoCapturing ? (
                                    <>
                                        <span className="inline-block w-2 h-2 rounded-full bg-red-400 animate-ping mr-1" />
                                        Transcribing…
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-3 h-3" />
                                        Auto-Caption (Gemini)
                                    </>
                                )}
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {/* Style Presets */}
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">🎨 Presets</label>
                                <div className="grid grid-cols-2 gap-1 max-h-[92px] overflow-y-auto custom-scrollbar">
                                    {CAPTION_STYLE_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            onClick={() => {
                                                setCaptionStylePreset(preset.id);
                                                setCaptionStyle((prev: any) => ({
                                                    ...prev,
                                                    fontId: preset.fontId,
                                                    fontSize: preset.fontSize,
                                                    color: preset.color,
                                                    bgEnabled: preset.bgEnabled,
                                                    bgColorHex: preset.bgColorHex,
                                                    bold: preset.bold,
                                                    italic: preset.italic,
                                                    outline: preset.outline,
                                                    alignment: preset.alignment,
                                                }));
                                            }}
                                            className={`px-2 py-2 rounded text-left text-[7px] font-bold uppercase border transition-all ${captionStylePreset === preset.id ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 ring-2 ring-purple-500/30' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'}`}
                                        >
                                            <div>{preset.label}</div>
                                            <div className="text-[6px] text-slate-500 normal-case font-normal">{preset.description}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {/* Font picker */}
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Font</label>
                                <div className="grid grid-cols-2 gap-1 max-h-[68px] overflow-y-auto custom-scrollbar">
                                    {textFontOptions.map((font) => (
                                        <button
                                            key={font.id}
                                            onClick={() => {
                                                setCaptionStylePreset(null);
                                                setCaptionStyle((prev: any) => ({ ...prev, fontId: font.id }));
                                            }}
                                            className={`px-2 py-1 rounded text-left text-[7px] font-bold uppercase border transition-colors ${captionStyle.fontId === font.id
                                                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                                                : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                                }`}
                                            style={{ fontFamily: font.family }}
                                        >
                                            {font.label.split(' ')[0]}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Size & Color */}
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block">Size <span className="text-slate-600 font-mono normal-case">{captionStyle.fontSize}px</span></label>
                                    <input
                                        type="range"
                                        min={14}
                                        max={72}
                                        value={captionStyle.fontSize}
                                        onChange={(e) => setCaptionStyle((prev: any) => ({ ...prev, fontSize: Number(e.target.value) }))}
                                        className="w-full accent-purple-400"
                                    />
                                </div>
                                <div>
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block">Color</label>
                                    <input
                                        type="color"
                                        value={captionStyle.color}
                                        onChange={(e) => setCaptionStyle((prev: any) => ({ ...prev, color: e.target.value }))}
                                        className="w-full h-7 rounded bg-transparent border border-white/10 cursor-pointer mt-0.5"
                                    />
                                </div>
                            </div>

                            {/* Background box */}
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Background Box</label>
                                    <button
                                        onClick={() => setCaptionStyle((prev: any) => ({ ...prev, bgEnabled: !prev.bgEnabled }))}
                                        className={`px-2 py-0.5 rounded text-[7px] font-black uppercase border transition-all ${captionStyle.bgEnabled
                                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                            : 'bg-white/5 text-slate-500 border-white/10'
                                            }`}
                                    >
                                        {captionStyle.bgEnabled ? 'ON' : 'OFF'}
                                    </button>
                                </div>
                                {captionStyle.bgEnabled && (
                                    <input
                                        type="color"
                                        value={captionStyle.bgColorHex}
                                        onChange={(e) => setCaptionStyle((prev: any) => ({ ...prev, bgColorHex: e.target.value }))}
                                        className="w-full h-6 rounded bg-transparent border border-white/10 cursor-pointer"
                                    />
                                )}
                            </div>

                            {/* Bold / Italic / Outline */}
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Text Style</label>
                                <div className="flex gap-1">
                                    <button
                                        onClick={() => setCaptionStyle((prev: any) => ({ ...prev, bold: !prev.bold }))}
                                        className={`flex-1 py-1.5 rounded border text-[8px] transition-all flex items-center justify-center ${captionStyle.bold ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                            }`}
                                    >
                                        <Bold className="w-3 h-3" />
                                    </button>
                                    <button
                                        onClick={() => setCaptionStyle((prev: any) => ({ ...prev, italic: !prev.italic }))}
                                        className={`flex-1 py-1.5 rounded border text-[8px] transition-all flex items-center justify-center ${captionStyle.italic ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                            }`}
                                    >
                                        <Italic className="w-3 h-3" />
                                    </button>
                                    <button
                                        onClick={() => setCaptionStyle((prev: any) => ({ ...prev, outline: !prev.outline }))}
                                        className={`flex-1 py-1.5 rounded border text-[8px] font-black uppercase transition-all ${captionStyle.outline ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                            }`}
                                        title="Text Outline"
                                    >
                                        T
                                    </button>
                                </div>
                            </div>

                            {/* Alignment */}
                            <div>
                                <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Alignment</label>
                                <div className="flex gap-1">
                                    {(['left', 'center', 'right'] as const).map((align) => {
                                        const AlignIcon = align === 'left' ? AlignLeft : align === 'center' ? AlignCenter : AlignRight;
                                        return (
                                            <button
                                                key={align}
                                                onClick={() => setCaptionStyle((prev: any) => ({ ...prev, alignment: align }))}
                                                className={`flex-1 py-1.5 rounded border transition-all flex items-center justify-center ${captionStyle.alignment === align
                                                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                                    : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                                    }`}
                                            >
                                                <AlignIcon className="w-3 h-3" />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Position */}
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Pos X</label>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={captionStyle.posX}
                                        onChange={(e) => setCaptionStyle((prev: any) => ({ ...prev, posX: Number(e.target.value) }))}
                                        className="w-full accent-purple-400"
                                    />
                                </div>
                                <div>
                                    <label className="text-[8px] font-bold uppercase tracking-widest text-slate-400">Pos Y</label>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={captionStyle.posY}
                                        onChange={(e) => setCaptionStyle((prev: any) => ({ ...prev, posY: Number(e.target.value) }))}
                                        className="w-full accent-purple-400"
                                    />
                                </div>
                            </div>

                            {/* Place on preview */}
                            <button
                                onClick={() => setIsCaptionPlacementMode(!isCaptionPlacementMode)}
                                className={`w-full py-1.5 rounded text-[8px] font-black uppercase border transition-colors ${isCaptionPlacementMode
                                    ? 'bg-purple-500 text-[#0B1020] border-purple-400'
                                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/15'
                                    }`}
                            >
                                {isCaptionPlacementMode ? 'Click Preview to Place' : 'Place on Preview'}
                            </button>
                        </div>
                    )}
                </div>
            );
        default:
            return null;
    }
});

export const QuickEditStyleScreen = memo(function QuickEditStyleScreen() {
    const { profile, session } = useAuth();

    const [isMobile, setIsMobile] = useState(false);
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);
    type FilterType =
        | 'none'
        | 'cinematic'
        | 'moody'
        | 'warm-tone'
        | 'cool-tone'
        | 'vintage'
        | 'black-white'
        | 'teal-orange'
        | 'dreamy-glow'
        | 'film-look'
        | 'vhs'
        | 'soft-skin'
        | 'neon-glow'
        | 'hdr-pop';

    const navigate = useNavigate();
    const location = useLocation();
    const mediaInputRef = useRef<HTMLInputElement>(null);

    // -- State Management --
    const [selectedStyle, setSelectedStyle] = useState("youtube");
    const { aspectRatio, applyAspectRatio, formattedRatio, getRatioValue } = useAspectRatio();
    const [isCustomFrameOpen, setIsCustomFrameOpen] = useState(false);
    const [fps, setFps] = useState(60);
    const [exportQuality, setExportQuality] = useState("1080p");
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
        preset: true,
        transform: false,
        cropping: false,
        speed: false,
        audio: false,
        text: false,
        fx: false
    });

    const [watermark, setWatermark] = useState(true);
    const [isPremiumModalOpen, setIsPremiumModalOpen] = useState(false);
    const [premiumFeature, setPremiumFeature] = useState<"watermark" | "4k" | "60fps" | "general">("general");
    const [isMusicPickerOpen, setIsMusicPickerOpen] = useState(false);
    const { selectedMusic, clearMusic } = useMusicContext();

    const handlePremiumIntercept = (feature: "watermark" | "4k" | "60fps") => {
        setPremiumFeature(feature);
        setIsPremiumModalOpen(true);
    };


    const [mediaItems, setMediaItems] = useState<Array<{ id: string, file: File | null, preview: string, type: 'video' | 'image', duration: number }>>([]);
    const [libraryAssets, setLibraryAssets] = useState<Array<{ id: string, file: File | null, preview: string, type: 'video' | 'image' | 'audio', duration: number }>>([]);
    const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
    const [leftTab, setLeftTab] = useState<'media' | 'stock' | 'audio' | 'titles' | 'transitions' | 'effects' | 'filters' | 'frames' | 'tools'>('media');
    const [isMediaPoolVisible, setIsMediaPoolVisible] = useState(true);
    const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
    const [audioTracks, setAudioTracks] = useState<Array<{ id: string, name: string, type: 'extracted' | 'direct', file?: File }>>([]);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [bgMusicUrl, setBgMusicUrl] = useState<string | null>(null);
    const [showAudioChoice, setShowAudioChoice] = useState(false);
    const [audioError, setAudioError] = useState<string | null>(null);
    const [extractingAudio, setExtractingAudio] = useState(false);
    const [isMuted, setIsMuted] = useState(true);
    const [history, setHistory] = useState<Array<string>>([]); // Store as JSON strings for easier comparison
    const [historyIndex, setHistoryIndex] = useState(-1);
    const createdPreviewUrlsRef = useRef<string[]>([]);

    // Manage audio object URL to prevent memory leaks
    useEffect(() => {
        if (audioTracks.length > 0 && audioTracks[0].file) {
            const url = URL.createObjectURL(audioTracks[0].file);
            setAudioUrl(url);
            return () => URL.revokeObjectURL(url);
        } else {
            setAudioUrl(null);
        }
    }, [audioTracks]);

    // Manage background music object URL/library URL
    useEffect(() => {
        if (selectedMusic) {
            if (selectedMusic.source === 'library' && selectedMusic.url) {
                setBgMusicUrl(selectedMusic.url);
            } else if (selectedMusic.source === 'device' && selectedMusic.file) {
                const url = URL.createObjectURL(selectedMusic.file);
                setBgMusicUrl(url);
                return () => URL.revokeObjectURL(url);
            }
        } else {
            setBgMusicUrl(null);
        }
    }, [selectedMusic]);

    useEffect(() => {
        return () => {
            createdPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
            createdPreviewUrlsRef.current = [];
        };
    }, []);

    const saveToUndo = useCallback((items: typeof mediaItems) => {
        const itemsStr = JSON.stringify(items);
        setHistory(prev => {
            // Don't save if identical to last state
            if (prev[historyIndex] === itemsStr) return prev;
            const newHistory = prev.slice(0, historyIndex + 1);
            return [...newHistory, itemsStr];
        });
        setHistoryIndex(prev => prev + 1);
    }, [historyIndex]);

    const undo = () => {
        if (historyIndex > 0) {
            const prevItems = JSON.parse(history[historyIndex - 1]);
            setMediaItems(prevItems);
            setHistoryIndex(prev => prev - 1);
        }
    };

    const redo = () => {
        if (historyIndex < history.length - 1) {
            const nextItems = JSON.parse(history[historyIndex + 1]);
            setMediaItems(nextItems);
            setHistoryIndex(prev => prev + 1);
        }
    };

    const getMediaDuration = (file: File): Promise<number> => {
        return new Promise((resolve) => {
            if (file.type.startsWith('image/')) {
                resolve(3.0); // Default 3s for images
                return;
            }
            const video = document.createElement('video');
            video.preload = 'metadata';
            video.onloadedmetadata = () => {
                resolve(video.duration);
            };
            video.onerror = () => resolve(3.0);
            video.src = URL.createObjectURL(file);
        });
    };

    const getMediaDurationFromPreview = (previewUrl: string, type: 'video' | 'image'): Promise<number> => {
        return new Promise((resolve) => {
            if (type === 'image') {
                resolve(3.0);
                return;
            }
            const video = document.createElement('video');
            video.preload = 'metadata';
            video.onloadedmetadata = () => {
                const duration = Number(video.duration || 0);
                resolve(duration > 0 ? duration : 10);
            };
            video.onerror = () => resolve(10);
            video.src = previewUrl;
        });
    };

    const [aiOptions, setAiOptions] = useState({
        subtitles: true,
        autoCuts: true,
        backgroundMusic: false,
        faceTracking: true,
    });
    const [prompt, setPrompt] = useState("");
    const [activeTool, setActiveTool] = useState<string | null>(null);
    const [isTextPlacementMode, setIsTextPlacementMode] = useState(false);
    const [isCategoriesOpen, setIsCategoriesOpen] = useState(true);
    const [overlayText, setOverlayText] = useState('');
    const [overlayFontId, setOverlayFontId] = useState('serif');
    const [overlayFontSize, setOverlayFontSize] = useState(48);
    const [overlayColor, setOverlayColor] = useState('#FFFFFF');
    const [overlayTextStylePreset, setOverlayTextStylePreset] = useState<string | null>(null);
    const [overlayPosX, setOverlayPosX] = useState(50);
    const [overlayPosY, setOverlayPosY] = useState(50);
    const [overlayBgEnabled, setOverlayBgEnabled] = useState(false);
    const [overlayBgColorHex, setOverlayBgColorHex] = useState('#000000');
    const [speedValue, setSpeedValue] = useState(1);
    const [rotationDegrees, setRotationDegrees] = useState(0);
    const [volumeLevel, setVolumeLevel] = useState(1);
    const [zoomToolAmount, setZoomToolAmount] = useState(1);
    const [zoomToolAmountX, setZoomToolAmountX] = useState(1);
    const [zoomToolAmountY, setZoomToolAmountY] = useState(1);
    const [isAspectLocked, setIsAspectLocked] = useState(true);
    const [posX, setPosX] = useState(0);
    const [posY, setPosY] = useState(0);
    const [flipH, setFlipH] = useState(false);
    const [flipV, setFlipV] = useState(false);
    const [cornerRadius, setCornerRadius] = useState(0);
    const [anchorX, setAnchorX] = useState(0);
    const [anchorY, setAnchorY] = useState(0);

    const [compositingShadow, setCompositingShadow] = useState(false);
    const [compositingBg, setCompositingBg] = useState(false);
    const [compositingEyeContact, setCompositingEyeContact] = useState(false);
    const [compositingRefocus, setCompositingRefocus] = useState(false);
    const [compositingRelight, setCompositingRelight] = useState(false);

    const [inspectorTab, setInspectorTab] = useState<'video' | 'audio' | 'speed' | 'animation'>('video');
    const [inspectorSubTab, setInspectorSubTab] = useState<'basic' | 'mask' | 'ai-matte'>('basic');
    const [isTransformExpanded, setIsTransformExpanded] = useState(true);
    const [isCompositingExpanded, setIsCompositingExpanded] = useState(true);
    const [isTransformEnabled, setIsTransformEnabled] = useState(true);
    const [isCompositingEnabled, setIsCompositingEnabled] = useState(true);

    useEffect(() => {
        if (isAspectLocked) {
            setZoomToolAmountX(zoomToolAmount);
            setZoomToolAmountY(zoomToolAmount);
        }
    }, [zoomToolAmount, isAspectLocked]);

    const getCombinedPreviewTransform = () => {
        let base = '';
        if (isTransformEnabled) {
            const scaleX = zoomToolAmountX * (flipH ? -1 : 1);
            const scaleY = zoomToolAmountY * (flipV ? -1 : 1);
            base = `translate(${posX}px, ${posY}px) scale(${scaleX}, ${scaleY}) rotate(${rotationDegrees}deg) `;
        }
        
        let shakeOffset = '';
        if (selectedEffect === 'shake') {
            const t = performance.now() / 100;
            const x = Math.sin(t * 18) * shakeStrength * 2.5;
            const y = Math.cos(t * 22) * shakeStrength * 2.5;
            shakeOffset = `translate(${x}px, ${y}px) `;
        }

        let rgbOffset = '';
        if (selectedEffect === 'rgb-split') {
            const offset = rgbSplitAmount;
            rgbOffset = `translate(${Math.sin(performance.now() / 150) * offset * 0.4}px, ${Math.cos(performance.now() / 180) * offset * 0.25}px) `;
        }

        let glitchOffset = '';
        if (selectedEffect === 'glitch') {
            const t = performance.now() / 130;
            const x = Math.sin(t * 25) * 2.5;
            const y = Math.cos(t * 31) * 1.8;
            glitchOffset = `translate(${x}px, ${y}px) `;
        }

        return `${base}${shakeOffset}${rgbOffset}${glitchOffset}`;
    };

    const [cropCenterX, setCropCenterX] = useState(50);
    const [cropCenterY, setCropCenterY] = useState(50);
    const [cropWidthPct, setCropWidthPct] = useState(100);
    const [cropHeightPct, setCropHeightPct] = useState(100);
    const [keyframeMode, setKeyframeMode] = useState<'none' | 'zoom-in' | 'zoom-out' | 'pulse'>('none');
    const [keyframeAmount, setKeyframeAmount] = useState(1.25);
    const [keyframeProgress, setKeyframeProgress] = useState(0);
    const [clipTrimRanges, setClipTrimRanges] = useState<Record<string, { start: number; end: number | null }>>({});
    const [clipSettings, setClipSettings] = useState<Record<string, any>>({});

    type TransitionType =
        | 'none'
        | 'fade-transition'
        | 'zoom-transition'
        | 'blur-transition'
        | 'swipe-transition'
        | 'spin-transition'
        | 'whip-pan-transition'
        | 'glitch-transition'
        | 'mask-transition'
        | 'flash-transition'
        | 'camera-shake-transition'
        | 'match-cut-transition'
        | 'speed-ramp-transition'
        | 'cross-dissolve'
        | 'slide-left'
        | 'slide-right'
        | 'dip-black'
        | 'dip-white';

    const [clipTransitions, setClipTransitions] = useState<Record<string, TransitionType>>({});
    const [transitionOverlay, setTransitionOverlay] = useState<{
        fromId: string;
        toId: string;
        type: TransitionType;
        startAt: number;
        durationMs: number;
    } | null>(null);
    const [transitionProgress, setTransitionProgress] = useState(0);
    const [selectedFilter, setSelectedFilter] = useState<FilterType>('none');
    const [blurAmount, setBlurAmount] = useState(10);
    const [selectedEffect, setSelectedEffect] = useState<'none' | 'fade-in' | 'blur' | 'zoom' | 'color-correction' | 'vintage' | 'black-white' | 'cinematic' | 'warm' | 'cool' | 'sepia' | 'hdr' | 'vivid' | 'soft-glow' | 'retro-film' | 'green-screen' | 'slow-motion' | 'glitch' | 'slide-left' | 'slide-right' | 'motion-tracking' | 'velocity' | 'motion-blur' | 'shake' | 'flash-effect' | 'rgb-split' | 'smooth-zoom' | 'film-grain' | 'old-tv'>('none');
    const [previewOpacity, setPreviewOpacity] = useState(1);
    const [previewZoom, setPreviewZoom] = useState(1);
    const [brightness, setBrightness] = useState(1);
    const [contrast, setContrast] = useState(1);
    const [saturation, setSaturation] = useState(1);
    const [slowMotionSpeed, setSlowMotionSpeed] = useState(0.25);
    const [glitchIntensity, setGlitchIntensity] = useState(1);
    const [velocitySpeed, setVelocitySpeed] = useState(1.5);
    const [motionBlurAmount, setMotionBlurAmount] = useState(3);
    const [shakeStrength, setShakeStrength] = useState(1.5);
    const [flashIntensity, setFlashIntensity] = useState(0.75);
    const [rgbSplitAmount, setRgbSplitAmount] = useState(12);
    const [smoothZoomAmount, setSmoothZoomAmount] = useState(0.35);
    const [filmGrainOpacity, setFilmGrainOpacity] = useState(0.4);
    const [animatedText, setAnimatedText] = useState('');

    // --- Caption state ---
    const [captions, setCaptions] = useState<Array<{ id: string; text: string; startTime: number; endTime: number; clipId?: string }>>([]);
    const [currentCaption, setCurrentCaption] = useState<{ id: string; text: string; startTime: number; endTime: number; clipId?: string } | null>(null);
    const [captionLanguage, setCaptionLanguage] = useState('en');
    const [captionStyle, setCaptionStyle] = useState({
        fontId: 'sans',
        fontSize: 32,
        color: '#FFFFFF',
        bgEnabled: true,
        bgColorHex: '#000000',
        alignment: 'center' as 'left' | 'center' | 'right',
        bold: true,
        italic: false,
        outline: false,
        posX: 50,
        posY: 85,
    });
    const [captionStylePreset, setCaptionStylePreset] = useState<string | null>(null);
    const getOverlayTextStylePresetCss = useCallback((preset: string | null) => {
        const baseStyle: any = {
            fontFamily: textFontOptions.find((f) => f.id === overlayFontId)?.family || textFontOptions[0].family,
            fontSize: `${overlayFontSize}px`,
            color: overlayColor,
            fontWeight: 700,
            letterSpacing: 'normal',
            textTransform: 'none',
            textShadow: '0 4px 14px rgba(0,0,0,0.75)',
            background: 'transparent',
            padding: undefined,
            borderRadius: undefined,
            border: undefined,
            lineHeight: 1.05,
            whiteSpace: 'pre-wrap',
        };

        switch (preset) {
            case 'cinematic-title':
                return {
                    ...baseStyle,
                    fontSize: `${Math.max(overlayFontSize, 60)}px`,
                    color: '#F8F3E8',
                    textTransform: 'uppercase',
                    letterSpacing: '0.15em',
                    textShadow: '0 20px 48px rgba(0,0,0,0.55)',
                    background: 'rgba(0,0,0,0.15)',
                    padding: '6px 12px',
                    borderRadius: '18px',
                };
            case 'animated-captions':
                return {
                    ...baseStyle,
                    fontSize: `${Math.max(overlayFontSize, 42)}px`,
                    textShadow: '0 8px 20px rgba(0,0,0,0.45)',
                    background: 'rgba(15,23,42,0.7)',
                    padding: '10px 16px',
                    borderRadius: '24px',
                    letterSpacing: '0.04em',
                };
            case 'kinetic-typography':
                return {
                    ...baseStyle,
                    fontSize: `${Math.max(overlayFontSize, 54)}px`,
                    fontWeight: 900,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    textShadow: '0 10px 34px rgba(0,0,0,0.35)',
                    background: 'rgba(255,255,255,0.04)',
                    padding: '8px 14px',
                    borderRadius: '14px',
                };
            case 'neon-glow-text':
                return {
                    ...baseStyle,
                    color: '#7CFC00',
                    textShadow: '0 0 12px rgba(124,252,0,0.8), 0 0 28px rgba(124,252,0,0.4), 0 0 48px rgba(124,252,0,0.2)',
                    fontWeight: 800,
                };
            case 'glitch-text':
                return {
                    ...baseStyle,
                    color: '#FFFFFF',
                    letterSpacing: '0.06em',
                    textShadow: '0 0 4px rgba(255,0,120,0.8), 0 0 8px rgba(0,220,255,0.65)',
                    fontWeight: 900,
                    background: 'rgba(0,0,0,0.2)',
                    padding: '8px 12px',
                    borderRadius: '12px',
                };
            case 'typewriter-text':
                return {
                    ...baseStyle,
                    fontFamily: 'monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                    letterSpacing: '0.12em',
                    color: '#E2E8F0',
                    background: 'rgba(3,7,18,0.85)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    textShadow: '0 3px 12px rgba(0,0,0,0.45)',
                };
            case 'bold-hype-text':
                return {
                    ...baseStyle,
                    color: '#FFD166',
                    fontWeight: 900,
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    textShadow: '0 0 20px rgba(255,209,102,0.65)',
                    background: 'rgba(20,20,30,0.55)',
                    padding: '8px 14px',
                    borderRadius: '18px',
                };
            case 'lyrics-text':
                return {
                    ...baseStyle,
                    fontSize: `${Math.max(overlayFontSize, 36)}px`,
                    color: '#F8FAFC',
                    fontStyle: 'italic',
                    letterSpacing: '0.04em',
                    textShadow: '0 18px 36px rgba(0,0,0,0.3)',
                    lineHeight: 1.2,
                };
            case 'minimal-clean-text':
                return {
                    ...baseStyle,
                    color: '#FFFFFF',
                    fontWeight: 600,
                    letterSpacing: '0.04em',
                    textShadow: 'none',
                    background: 'rgba(255,255,255,0.08)',
                    padding: '6px 10px',
                    borderRadius: '10px',
                };
            case '3d-text':
                return {
                    ...baseStyle,
                    color: '#F8FAFC',
                    textShadow: '2px 2px 0 rgba(15,23,42,0.95), 6px 6px 16px rgba(0,0,0,0.35)',
                    letterSpacing: '0.05em',
                    fontWeight: 900,
                };
            case 'subtitle-style-text':
                return {
                    ...baseStyle,
                    fontSize: `${Math.max(overlayFontSize * 0.75, 24)}px`,
                    letterSpacing: '0.04em',
                    color: '#FFFFFF',
                    background: 'rgba(0,0,0,0.78)',
                    padding: '8px 14px',
                    borderRadius: '12px',
                    textTransform: 'none',
                    lineHeight: 1.2,
                };
            case 'motion-tracking-text':
                return {
                    ...baseStyle,
                    color: '#FFFFFF',
                    letterSpacing: '0.16em',
                    textShadow: '0 14px 28px rgba(0,0,0,0.35)',
                    background: 'rgba(0,0,0,0.24)',
                    padding: '10px 16px',
                    borderRadius: '999px',
                    fontWeight: 800,
                };
            default:
                return baseStyle;
        }
    }, [overlayFontId, overlayFontSize, overlayColor]);

    const getOverlayTextEffectForPreset = useCallback((preset: string | null) => {
        if (preset === 'animated-captions') return 'animated-captions';
        if (preset === 'motion-tracking-text') return 'motion-tracking';
        return 'none';
    }, []);
    const [isCaptionPlacementMode, setIsCaptionPlacementMode] = useState(false);
    const [isAutoCapturing, setIsAutoCapturing] = useState(false);
    const [autoCaptionStatus, setAutoCaptionStatus] = useState('');

    // --- Read-line state ---
    const [showReadLine, setShowReadLine] = useState(false);
    const [readLineDirection, setReadLineDirection] = useState<'horizontal' | 'vertical'>('horizontal');
    const [readLinePosition, setReadLinePosition] = useState<number>(0);

    // --- Auto-caption: stopAutoCaptionRef lets us stop capture from outside the closure ---
    const stopAutoCaptionRef = useRef<(() => void) | null>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const isPlayingRef = useRef(false);
    const [progress, setProgress] = useState(0);
    const [isToolboxOpen, setIsToolboxOpen] = useState(false);
    const [timelineSize, setTimelineSize] = useState<'minimized' | 'normal' | 'maximized'>('normal');

    const videoRef = useRef<HTMLVideoElement>(null);
    const previewFrameRef = useRef<HTMLDivElement>(null);
    const pendingTransitionSeekRef = useRef<{ clipId: string; seekTime: number } | null>(null);
    const lastTriggeredEndRef = useRef<string | null>(null);

    // --- Auto-caption handler (Gemini via backend) ---
    const handleAutoCaption = useCallback(async () => {
        // Find the active video clip or the first video clip
        const activeClip = mediaItems.find(item => item.id === activePreviewId && item.type === 'video')
            || mediaItems.find(item => item.type === 'video');

        if (!activeClip || !activeClip.file) {
            setAutoCaptionStatus('❌ No video clip loaded to transcribe. Add a video clip first.');
            return;
        }

        setIsAutoCapturing(true);
        setAutoCaptionStatus('🎙️ Sending video to Gemini for transcription…');

        try {
            const formData = new FormData();
            formData.append('file', activeClip.file);

            const response = await fetch(buildApiUrl('/api/transcribe'), {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.error || 'Failed to transcribe audio.');
            }

            const geminiSegments = data.segments || [];
            if (geminiSegments.length === 0) {
                setAutoCaptionStatus('⚠️ Transcription completed, but no speech was detected.');
                setIsAutoCapturing(false);
                return;
            }

            // Convert Gemini segments into the required captions format
            const newCaptions = geminiSegments.map((seg: any) => ({
                id: Math.random().toString(36).substr(2, 9),
                text: (seg.text || '').trim(),
                startTime: seg.start,
                endTime: seg.end,
                clipId: activePreviewId,
            }));

            // Set the captions state, preserving other clips
            setCaptions((prev: any) => [
                ...prev.filter((c: any) => c.clipId !== activePreviewId),
                ...newCaptions
            ]);
            setAutoCaptionStatus('✅ Captions generated successfully using Gemini!');
        } catch (error: any) {
            console.error('Gemini transcription failed:', error);
            setAutoCaptionStatus(`❌ Transcription failed: ${error.message || 'Unknown error'}`);
        } finally {
            setIsAutoCapturing(false);
        }
    }, [mediaItems, activePreviewId, setCaptions, setIsAutoCapturing, setAutoCaptionStatus]);

    const greenScreenCanvasRef = useRef<HTMLCanvasElement>(null);
    const greenScreenAnimationRef = useRef<number | null>(null);
    const previousFrameRef = useRef<ImageData | null>(null);
    const audioRef = useRef<HTMLAudioElement>(null);
    const bgMusicRef = useRef<HTMLAudioElement>(null);
    const thumbnailVideoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
    const lastLoadedIdRef = useRef<string | null>(null);

    const activePreviewItem = mediaItems.find((i) => i.id === activePreviewId) || libraryAssets.find((i) => i.id === activePreviewId) || null;

    const getTrimRangeForItem = useCallback((itemId: string, duration: number) => {
        const range = clipTrimRanges[itemId];
        const safeDuration = Math.max(0.01, Number(duration) || 0.01);
        const start = Math.max(0, Math.min(safeDuration - 0.01, Number(range?.start) || 0));
        const rawEnd = range?.end;
        const end = rawEnd == null
            ? safeDuration
            : Math.max(start + 0.01, Math.min(safeDuration, Number(rawEnd) || safeDuration));
        return { start, end };
    }, [clipTrimRanges]);

    const getEffectiveDurationForItem = useCallback((item: { id: string; type: 'video' | 'image'; duration: number }) => {
        if (item.type !== 'video') return item.duration;
        const { start, end } = getTrimRangeForItem(item.id, item.duration);
        return Math.max(0.01, end - start);
    }, [getTrimRangeForItem]);

    const getTotalEffectiveDuration = useCallback(() => {
        return mediaItems.reduce((acc, item) => acc + getEffectiveDurationForItem(item), 0);
    }, [mediaItems, getEffectiveDurationForItem]);

    const globalCurrentTime = useMemo(() => {
        const totalDuration = getTotalEffectiveDuration();
        return (progress / 100) * totalDuration;
    }, [progress, mediaItems, getTotalEffectiveDuration]);

    const getClipGlobalStart = useCallback((clipId: string) => {
        let accumulated = 0;
        for (const item of mediaItems) {
            if (item.id === clipId) {
                return accumulated;
            }
            accumulated += getEffectiveDurationForItem(item);
        }
        return 0;
    }, [mediaItems, getEffectiveDurationForItem]);

    const getTargetStartTime = useCallback((item: any) => {
        const trim = getTrimRangeForItem(item.id, item.duration);
        if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === item.id) {
            return Math.min(trim.end, trim.start + pendingTransitionSeekRef.current.seekTime);
        }
        return trim.start;
    }, [getTrimRangeForItem]);

    // Load settings per clip when switching activePreviewId
    useEffect(() => {
        lastTriggeredEndRef.current = null;
        if (!activePreviewId) return;
        const settings = clipSettings[activePreviewId] || {};

        setSelectedEffect(settings.selectedEffect || 'none');
        setSelectedFilter(settings.selectedFilter || 'none');
        setSpeedValue(settings.speedValue ?? 1);
        setRotationDegrees(settings.rotationDegrees ?? 0);
        setVolumeLevel(settings.volumeLevel ?? 1);
        setZoomToolAmount(settings.zoomToolAmount ?? 1);

        setCropCenterX(settings.cropCenterX ?? 50);
        setCropCenterY(settings.cropCenterY ?? 50);
        setCropWidthPct(settings.cropWidthPct ?? 100);
        setCropHeightPct(settings.cropHeightPct ?? 100);

        setKeyframeMode(settings.keyframeMode || 'none');
        setKeyframeAmount(settings.keyframeAmount ?? 1.25);

        setOverlayText(settings.overlayText || '');
        setOverlayTextStylePreset(settings.overlayTextStylePreset || null);
        setOverlayFontId(settings.overlayFontId || 'serif');
        setOverlayFontSize(settings.overlayFontSize ?? 48);
        setOverlayColor(settings.overlayColor || '#FFFFFF');
        setOverlayPosX(settings.overlayPosX ?? 50);
        setOverlayPosY(settings.overlayPosY ?? 50);
        setOverlayBgEnabled(settings.overlayBgEnabled ?? false);
        setOverlayBgColorHex(settings.overlayBgColorHex || '#000000');

        setBlurAmount(settings.blurAmount ?? 10);
        setBrightness(settings.brightness ?? 1);
        setContrast(settings.contrast ?? 1);
        setSaturation(settings.saturation ?? 1);
        setSlowMotionSpeed(settings.slowMotionSpeed ?? 0.25);
        setGlitchIntensity(settings.glitchIntensity ?? 1);
        // Existing effect params
        setVelocitySpeed(settings.velocitySpeed ?? 1.5);
        setMotionBlurAmount(settings.motionBlurAmount ?? 3);
        setShakeStrength(settings.shakeStrength ?? 1.5);
        setFlashIntensity(settings.flashIntensity ?? 0.75);
        setRgbSplitAmount(settings.rgbSplitAmount ?? 12);
        setSmoothZoomAmount(settings.smoothZoomAmount ?? 0.35);
        setFilmGrainOpacity(settings.filmGrainOpacity ?? 0.4);

        // Clear pending seek offset if active clip is an image and we are paused
        const activeItem = mediaItems.find(i => i.id === activePreviewId);
        if (!isPlaying && activeItem?.type === 'image') {
            if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === activePreviewId) {
                pendingTransitionSeekRef.current = null;
            }
        }

        const timer = setTimeout(() => {
            lastLoadedIdRef.current = activePreviewId;
        }, 0);
        return () => clearTimeout(timer);
    }, [activePreviewId, isPlaying, mediaItems]);


    // Sync state changes to clipSettings per clip
    useEffect(() => {
        if (!activePreviewId) return;
        if (lastLoadedIdRef.current !== activePreviewId) return;
        setClipSettings(prev => {
            const current = prev[activePreviewId] || {};
            if (
                current.selectedEffect === selectedEffect &&
                current.selectedFilter === selectedFilter &&
                current.speedValue === speedValue &&
                current.rotationDegrees === rotationDegrees &&
                current.volumeLevel === volumeLevel &&
                current.zoomToolAmount === zoomToolAmount &&
                current.cropCenterX === cropCenterX &&
                current.cropCenterY === cropCenterY &&
                current.cropWidthPct === cropWidthPct &&
                current.cropHeightPct === cropHeightPct &&
                current.keyframeMode === keyframeMode &&
                current.keyframeAmount === keyframeAmount &&
                current.overlayText === overlayText &&
                current.overlayTextStylePreset === overlayTextStylePreset &&
                current.overlayFontId === overlayFontId &&
                current.overlayFontSize === overlayFontSize &&
                current.overlayColor === overlayColor &&
                current.overlayPosX === overlayPosX &&
                current.overlayPosY === overlayPosY &&
                current.overlayBgEnabled === overlayBgEnabled &&
                current.overlayBgColorHex === overlayBgColorHex &&
                current.blurAmount === blurAmount &&
                current.brightness === brightness &&
                current.contrast === contrast &&
                current.saturation === saturation &&
                current.slowMotionSpeed === slowMotionSpeed &&
                current.glitchIntensity === glitchIntensity &&
                current.velocitySpeed === velocitySpeed &&
                current.motionBlurAmount === motionBlurAmount &&
                current.shakeStrength === shakeStrength &&
                current.flashIntensity === flashIntensity &&
                current.rgbSplitAmount === rgbSplitAmount &&
                current.smoothZoomAmount === smoothZoomAmount &&
                current.filmGrainOpacity === filmGrainOpacity
            ) {
                return prev;
            }

            return {
                ...prev,
                [activePreviewId]: {
                    selectedEffect,
                    selectedFilter,
                    speedValue,
                    rotationDegrees,
                    volumeLevel,
                    zoomToolAmount,
                    cropCenterX,
                    cropCenterY,
                    cropWidthPct,
                    cropHeightPct,
                    keyframeMode,
                    keyframeAmount,
                    overlayText,
                    overlayTextStylePreset,
                    overlayFontId,
                    overlayFontSize,
                    overlayColor,
                    overlayPosX,
                    overlayPosY,
                    overlayBgEnabled,
                    overlayBgColorHex,
                    blurAmount,
                    brightness,
                    contrast,
                    saturation,
                    slowMotionSpeed,
                    glitchIntensity,
                    velocitySpeed,
                    motionBlurAmount,
                    shakeStrength,
                    flashIntensity,
                    rgbSplitAmount,
                    smoothZoomAmount,
                    filmGrainOpacity,
                }
            };
        });
    }, [
        activePreviewId,
        selectedEffect,
        selectedFilter,
        speedValue,
        rotationDegrees,
        volumeLevel,
        zoomToolAmount,
        cropCenterX,
        cropCenterY,
        cropWidthPct,
        cropHeightPct,
        keyframeMode,
        keyframeAmount,
        overlayText,
        overlayTextStylePreset,
        overlayFontId,
        overlayFontSize,
        overlayColor,
        overlayPosX,
        overlayPosY,
        overlayBgEnabled,
        overlayBgColorHex,
        blurAmount,
        brightness,
        contrast,
        saturation,
        slowMotionSpeed,
        glitchIntensity,
        velocitySpeed,
        motionBlurAmount,
        shakeStrength,
        flashIntensity,
        rgbSplitAmount,
        smoothZoomAmount,
        filmGrainOpacity,
    ]);


    // Keep isPlayingRef in sync with state so event-handler closures always
    // read the current value without stale-closure issues.
    useEffect(() => {
        isPlayingRef.current = isPlaying;
    }, [isPlaying]);

    const safePlay = useCallback((videoElement: HTMLVideoElement | null) => {
        // Use ref so this works even when called from stale event-handler closures
        if (!videoElement || !videoElement.isConnected || !isPlayingRef.current) return;

        // Check if video is already playing
        if (!videoElement.paused) return;

        videoElement.play().catch(err => {
            if (err.name === 'AbortError') {
                console.log("📹 [PLAYBACK] Play request aborted (media unmounted/reloaded).");
                return;
            }
            console.warn("📹 [PLAYBACK] Play failed, trying muted fallback:", err);
            setIsMuted(true);
            videoElement.muted = true;
            if (videoElement.isConnected && isPlayingRef.current && videoElement.paused) {
                videoElement.play().catch(e => console.log("Muted play fallback failed", e));
            }
        });
    }, [setIsMuted]);


    const triggerClipTransition = useCallback((nextId: string) => {
        if (!activePreviewId || activePreviewId === nextId) {
            setActivePreviewId(nextId);
            return;
        }

        // Transition is primarily defined by the outgoing (currently playing) clip.
        // Keep next-clip fallback so existing assignments still work.
        const transitionType = clipTransitions[activePreviewId] || clipTransitions[nextId] || 'none';
        if (transitionType === 'none') {
            setActivePreviewId(nextId);
            return;
        }

        // Pause the main video during transition - the overlay will show both clips
        if (videoRef.current) {
            videoRef.current.pause();
            console.log("📹 [PLAYBACK] Paused main video during transition overlay");
        }

        setTransitionOverlay({
            fromId: activePreviewId,
            toId: nextId,
            type: transitionType,
            startAt: performance.now(),
            durationMs: 1400,
        });
        setTransitionProgress(0);
    }, [activePreviewId, clipTransitions]);

    // Select clip for preview, optionally triggering transition animation
    const selectPreviewWithTransition = useCallback((nextId: string | null) => {
        if (!nextId) {
            setActivePreviewId(null);
            return;
        }
        setActivePreviewId(nextId);
    }, []);

    const playNextMedia = useCallback((endedClipId?: string) => {
        const currentId = endedClipId || activePreviewId;
        if (!currentId) return;

        if (endedClipId && endedClipId !== activePreviewId) {
            console.log("📹 [PLAYBACK] playNextMedia ignored stale end event for:", endedClipId, "current active:", activePreviewId);
            return;
        }

        console.log("📹 [PLAYBACK] playNextMedia called for item:", currentId);
        const currentIndex = mediaItems.findIndex(i => i.id === currentId);
        if (currentIndex !== -1 && currentIndex < mediaItems.length - 1) {
            const nextId = mediaItems[currentIndex + 1].id;
            console.log("📹 [PLAYBACK] Transitioning to next clip:", nextId);
            triggerClipTransition(nextId);
            setIsPlaying(true);
        } else {
            console.log("📹 [PLAYBACK] No more clips to play");
            setIsPlaying(false);
        }
    }, [activePreviewId, mediaItems, triggerClipTransition]);

    const togglePlay = () => {
        console.log("📹 [PLAYBACK] togglePlay called, current isPlaying:", isPlaying);
        const activeItem = mediaItems.find(i => i.id === activePreviewId);

        console.log("📹 [PLAYBACK] Active item:", { id: activeItem?.id, type: activeItem?.type, hasVideoRef: !!videoRef.current });

        // If there are no media items, don't try to play
        if (!activeItem || mediaItems.length === 0) {
            console.log("📹 [PLAYBACK] No active item or media items");
            return;
        }

        // For video items, control the video element
        if (activeItem.type === 'video') {
            console.log("📹 [PLAYBACK] Detected video type, videoRef.current:", videoRef.current);
            const trim = getTrimRangeForItem(activeItem.id, activeItem.duration);
            if (isPlaying) {
                console.log("📹 [PLAYBACK] Pausing video");
                setIsPlaying(false);
            } else {
                console.log("📹 [PLAYBACK] Starting video from:", trim.start);
                // Reset to trim start if outside trim range
                if (videoRef.current && (videoRef.current.currentTime < trim.start || videoRef.current.currentTime > trim.end)) {
                    videoRef.current.currentTime = trim.start;
                }
                setIsPlaying(true);
            }
        } else {
            // For images or when no video ref, just toggle the playing state
            console.log("📹 [PLAYBACK] Toggling play for image or no ref");
            setIsPlaying(!isPlaying);
        }
    };

    const handleTimeUpdate = () => {
        if (videoRef.current && mediaItems.length > 0) {
            const activeIndex = mediaItems.findIndex(i => i.id === activePreviewId);
            if (activeIndex < 0) return; // Safety check

            // If we are currently waiting for a transition seek to complete, ignore or hold the position
            if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === activePreviewId) {
                console.log("📹 [PLAYBACK] handleTimeUpdate ignored because transition seek is pending for:", activePreviewId);
                return;
            }

            const activeItem = activeIndex >= 0 ? mediaItems[activeIndex] : null;
            const timeBefore = mediaItems
                .slice(0, activeIndex)
                .reduce((acc, item) => acc + getEffectiveDurationForItem(item), 0);
            const totalDuration = getTotalEffectiveDuration();

            let currentLocalTime = videoRef.current.currentTime;
            if (activeItem?.type === 'video') {
                const trim = getTrimRangeForItem(activeItem.id, activeItem.duration);
                if (currentLocalTime < trim.start) {
                    videoRef.current.currentTime = trim.start;
                    currentLocalTime = trim.start;
                }
                if (currentLocalTime >= trim.end) {
                    if (lastTriggeredEndRef.current !== activeItem.id) {
                        lastTriggeredEndRef.current = activeItem.id;
                        console.log("📹 [PLAYBACK] Clip reached end in handleTimeUpdate:", activeItem.id);
                        setProgress(((timeBefore + (trim.end - trim.start)) / (totalDuration || 1)) * 100 || 0);
                        playNextMedia(activeItem.id);
                    }
                    return;
                }
                currentLocalTime = Math.max(0, currentLocalTime - trim.start);
            }

            const globalTime = timeBefore + currentLocalTime;
            const p = (globalTime / totalDuration) * 100;
            setProgress(p || 0);

            // Sync background music time to match globalTime
            if (bgMusicRef.current && selectedMusic) {
                const targetTime = (selectedMusic.startTime ?? 0) + globalTime;
                if (Math.abs(bgMusicRef.current.currentTime - targetTime) > 0.3) {
                    bgMusicRef.current.currentTime = targetTime;
                }
            }

            if (selectedEffect === 'fade-in') {
                const duration = videoRef.current.duration || 0;
                if (duration > 0) {
                    const fadeWindow = duration * 0.5;
                    const opacity = Math.min(1, videoRef.current.currentTime / Math.max(fadeWindow, 0.001));
                    setPreviewOpacity(opacity);
                } else {
                    setPreviewOpacity(0);
                }
            } else {
                setPreviewOpacity(1);
            }

            if (selectedEffect === 'zoom') {
                const duration = videoRef.current.duration || 0;
                const progress = duration > 0 ? videoRef.current.currentTime / duration : 0;
                setPreviewZoom(1 + progress * 1.5);
            } else {
                setPreviewZoom(1);
            }

            if (activeItem?.type === 'video') {
                const trim = getTrimRangeForItem(activeItem.id, activeItem.duration);
                const localDuration = Math.max(0.01, trim.end - trim.start);
                const localTime = Math.max(0, (videoRef.current.currentTime || 0) - trim.start);
                setKeyframeProgress(Math.max(0, Math.min(1, localTime / localDuration)));
            }

            // Update active caption based on current video time
            const ct = videoRef.current.currentTime;
            const activeCaption = captions.find(c => (!c.clipId || c.clipId === activePreviewId) && ct >= c.startTime && ct < c.endTime) ?? null;
            setCurrentCaption(activeCaption);
        }
    };

    const handleTimelineClick = useCallback((globalSeekTime: number) => {
        const totalDuration = getTotalEffectiveDuration();
        if (totalDuration === 0) return;

        const clampedSeekTime = Math.max(0, Math.min(totalDuration, globalSeekTime));
        const pos = (clampedSeekTime / totalDuration) * 100;

        // Find which item this global time corresponds to
        let accumulated = 0;
        for (const item of mediaItems) {
            const itemEffectiveDuration = getEffectiveDurationForItem(item);
            if (clampedSeekTime <= accumulated + itemEffectiveDuration) {
                const offset = clampedSeekTime - accumulated;
                setActivePreviewId(item.id);
                // Use a tiny timeout to let the video/img mount before seeking
                setTimeout(() => {
                    if (videoRef.current && item.type === 'video') {
                        const trim = getTrimRangeForItem(item.id, item.duration);
                        videoRef.current.currentTime = Math.max(trim.start, Math.min(trim.end, trim.start + offset));
                    }
                    if (bgMusicRef.current && selectedMusic) {
                        bgMusicRef.current.currentTime = (selectedMusic.startTime ?? 0) + globalSeekTime;
                    }
                }, 10);
                break;
            }
            accumulated += itemEffectiveDuration;
        }
        setProgress(pos);
        setReadLinePosition(pos);
    }, [mediaItems, getEffectiveDurationForItem, getTotalEffectiveDuration, setActivePreviewId, getTrimRangeForItem]);

    const moveReadLine = (deltaSeconds: number) => {
        const totalDuration = getTotalEffectiveDuration();
        if (totalDuration === 0) return;
        const currentTime = (progress / 100) * totalDuration;
        const nextTime = Math.max(0, Math.min(totalDuration, currentTime + deltaSeconds));
        handleTimelineClick(nextTime);
        const nextPos = (nextTime / totalDuration) * 100;
        setReadLinePosition(nextPos);
        setProgress(nextPos);
    };

    useEffect(() => {
        if (showReadLine) {
            setReadLinePosition(progress);
        }
    }, [showReadLine, progress]);

    // Handle play/pause state
    useEffect(() => {
        const activeItem = mediaItems.find(i => i.id === activePreviewId);
        console.log("📹 [PLAYBACK] useEffect triggered:", {
            isPlaying,
            activeId: activePreviewId,
            activeItemType: activeItem?.type,
            hasVideoRef: !!videoRef.current
        });

        if (!videoRef.current || !activeItem || activeItem.type !== 'video') {
            console.log("📹 [PLAYBACK] useEffect skipped - video ref or active item missing", {
                videoRef: !!videoRef.current,
                activeItem: !!activeItem,
                isVideo: activeItem?.type === 'video'
            });
            return;
        }

        const video = videoRef.current;
        console.log("📹 [PLAYBACK] useEffect updating play state:", { isPlaying, videoElementExists: !!video });

        if (isPlaying) {
            safePlay(video);
        } else {
            video.pause();
        }
    }, [isPlaying, activePreviewId, safePlay]);

    // Sync background audio with main playback
    useEffect(() => {
        if (audioRef.current && audioUrl) {
            if (isPlaying) {
                audioRef.current.play().catch(e => console.log("Audio play blocked", e));
            } else {
                audioRef.current.pause();
            }
        }
    }, [isPlaying, audioTracks.length, audioUrl]);

    // Sync background music with main playback
    useEffect(() => {
        if (bgMusicRef.current && bgMusicUrl) {
            if (isPlaying) {
                bgMusicRef.current.play().catch(e => console.log("Background music play blocked", e));
            } else {
                bgMusicRef.current.pause();
            }
        }
    }, [isPlaying, bgMusicUrl]);

    useEffect(() => {
        const isMutedDeck = isMuted;

        // Set video element volume/mute
        if (videoRef.current) {
            const videoShouldMute = isMutedDeck || (selectedMusic ? selectedMusic.muteOriginal : false);
            videoRef.current.muted = videoShouldMute;
            videoRef.current.volume = videoShouldMute ? 0 : Math.max(0, Math.min(1, volumeLevel));
        }

        // Set upload audio track volume/mute
        if (audioRef.current) {
            audioRef.current.muted = isMutedDeck;
            audioRef.current.volume = isMutedDeck ? 0 : Math.max(0, Math.min(1, volumeLevel));
        }

        // Set background music volume/mute
        if (bgMusicRef.current && selectedMusic) {
            bgMusicRef.current.muted = isMutedDeck;
            const bgVolume = (selectedMusic.volume ?? 80) / 100;
            bgMusicRef.current.volume = isMutedDeck ? 0 : bgVolume;
        }
    }, [isMuted, volumeLevel, selectedMusic]);

    // Duplicate playback useEffect removed to prevent conflicts

    useEffect(() => {
        if (selectedEffect === 'none') {
            setPreviewOpacity(1);
            setPreviewZoom(1);
            return;
        }
        if (selectedEffect === 'fade-in') {
            setPreviewOpacity(0);
        } else {
            setPreviewOpacity(1);
        }

        if (selectedEffect !== 'zoom') {
            setPreviewZoom(1);
        }
    }, [selectedEffect, activePreviewId]);

    useEffect(() => {
        if (!videoRef.current) return;
        let effectSpeed = 1;
        if (selectedEffect === 'slow-motion') effectSpeed = slowMotionSpeed;
        if (selectedEffect === 'velocity') effectSpeed = typeof velocitySpeed === 'number' ? velocitySpeed : 1.5;
        const manualSpeed = Math.abs(speedValue - 1) > 0.001 ? speedValue : effectSpeed;
        const resolvedSpeed = Math.max(0.1, Math.min(3, manualSpeed));
        videoRef.current.playbackRate = resolvedSpeed;
    }, [selectedEffect, slowMotionSpeed, velocitySpeed, speedValue, activePreviewId]);

    useEffect(() => {
        const activeItem = mediaItems.find((i) => i.id === activePreviewId);
        if (!activeItem || activeItem.type !== 'video' || !videoRef.current) return;
        if (videoRef.current.readyState < 1) return; // Wait for metadata before clamping/seeking
        const targetStart = getTargetStartTime(activeItem);
        const trim = getTrimRangeForItem(activeItem.id, activeItem.duration);
        if (videoRef.current.currentTime < targetStart || videoRef.current.currentTime > trim.end) {
            videoRef.current.currentTime = targetStart;
            if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === activePreviewId) {
                pendingTransitionSeekRef.current = null;
            }
        }
    }, [activePreviewId, mediaItems, getTrimRangeForItem, clipTrimRanges, getTargetStartTime]);

    // Compute overlay text style CSS from selected preset for use in preview
    const overlayTextStylePresetCss = getOverlayTextStylePresetCss(overlayTextStylePreset);

    useEffect(() => {
        const activeCanvasMode = CANVAS_PREVIEW_EFFECTS.includes(selectedEffect)
            ? selectedEffect
            : CANVAS_PREVIEW_FILTERS.includes(selectedFilter)
                ? selectedFilter
                : null;

        if (!activeCanvasMode) {
            if (greenScreenAnimationRef.current !== null) {
                cancelAnimationFrame(greenScreenAnimationRef.current);
                greenScreenAnimationRef.current = null;
            }
            previousFrameRef.current = null;
            return;
        }

        const video = videoRef.current;
        const canvas = greenScreenCanvasRef.current;
        if (!video || !canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const drawGreenScreen = () => {
            if (video.videoWidth > 0 && video.videoHeight > 0) {
                if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                    canvas.width = video.videoWidth;
                    canvas.height = video.videoHeight;
                }

                ctx.save();
                if (activeCanvasMode === 'shake') {
                    const strength = typeof shakeStrength !== 'undefined' ? shakeStrength : 1.5;
                    const t = performance.now() / 1000;
                    const x = Math.sin(t * 22) * strength * 4.5;
                    const y = Math.cos(t * 17) * strength * 3.5;
                    ctx.translate(x, y);
                }
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                ctx.restore();

                if (activeCanvasMode === 'green-screen') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;

                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];
                        if (g > 120 && Math.abs(r - b) < 40) {
                            data[i + 3] = 0;
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                }

                if (activeCanvasMode === 'glitch') {
                    for (let i = 0; i < glitchIntensity * 30; i++) {
                        const x = (Math.sin(Date.now() * 0.01 + i) + 1) * canvas.width * 0.5;
                        const y = Math.random() * canvas.height;
                        ctx.fillStyle = `rgb(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255})`;
                        ctx.fillRect(x, y, 3, 1);
                    }
                }

                if (activeCanvasMode === 'vintage') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;

                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];

                        // Old-film wash: warmer lows + reduced saturation.
                        data[i] = r * 0.7 + 20;
                        data[i + 1] = g * 0.6 + 15;
                        data[i + 2] = b * 0.5 + 10;

                        const grain = (Math.random() - 0.5) * 30;
                        data[i] = Math.max(0, Math.min(255, data[i] + grain));
                        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
                        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
                    }

                    ctx.putImageData(imageData, 0, 0);
                }

                if (activeCanvasMode === 'soft-glow') {
                    ctx.save();
                    ctx.globalAlpha = 0.45;
                    ctx.filter = 'blur(6px) brightness(1.2)';
                    ctx.globalCompositeOperation = 'screen';
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    ctx.restore();
                }

                if (activeCanvasMode === 'retro-film') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;

                    for (let i = 0; i < data.length; i += 4) {
                        data[i + 2] = data[i + 2] * 0.85;
                        data[i + 1] = Math.min(255, data[i + 1] * 1.05);

                        if (Math.random() < 0.001) {
                            data[i] = 255;
                            data[i + 1] = 255;
                            data[i + 2] = 255;
                        }
                    }

                    ctx.putImageData(imageData, 0, 0);

                    ctx.save();
                    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
                    ctx.lineWidth = 1;
                    for (let y = 0; y < canvas.height; y += 4) {
                        ctx.beginPath();
                        ctx.moveTo(0, y);
                        ctx.lineTo(canvas.width, y);
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                if (activeCanvasMode === 'old-tv') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;
                    const w = canvas.width;
                    const h = canvas.height;

                    // Faster chromatic aberration, noise, color grade, and scanlines in one pass
                    const tempBuffer = new Uint8ClampedArray(data);

                    for (let y = 0; y < h; y++) {
                        const isScanline = (y % 4 === 0 || y % 4 === 1);
                        const scanlineFactor = isScanline ? 0.82 : 1.0;

                        for (let x = 0; x < w; x++) {
                            const destIdx = (y * w + x) * 4;

                            // Chromatic aberration (chromashift: cbh=3, cbv=2, crh=-3, crv=-2)
                            const rx = Math.max(0, Math.min(w - 1, x - 3));
                            const ry = Math.max(0, Math.min(h - 1, y - 2));
                            const rIdx = (ry * w + rx) * 4;

                            const bx = Math.max(0, Math.min(w - 1, x + 3));
                            const by = Math.max(0, Math.min(h - 1, y + 2));
                            const bIdx = (by * w + bx) * 4;

                            let r = tempBuffer[rIdx];
                            let g = tempBuffer[destIdx + 1];
                            let b = tempBuffer[bIdx + 2];

                            // Contrast (1.12), brightness (+5), and saturation (0.85) adjustments
                            r = (r - 128) * 1.12 + 128 + 5;
                            g = (g - 128) * 1.12 + 128 + 5;
                            b = (b - 128) * 1.12 + 128 + 5;

                            const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                            r = gray + (r - gray) * 0.85;
                            g = gray + (g - gray) * 0.85;
                            b = gray + (b - gray) * 0.85;

                            // Warm hue/tint shift
                            r = r * 1.02;
                            g = g * 1.01;
                            b = b * 0.96;

                            // Per-frame noise
                            const grain = (Math.random() - 0.5) * 26;
                            r += grain;
                            g += grain;
                            b += grain;

                            // Scanline factor
                            r *= scanlineFactor;
                            g *= scanlineFactor;
                            b *= scanlineFactor;

                            // Vignette (angle=0.6)
                            const dx = (x - w / 2) / (w / 2);
                            const dy = (y - h / 2) / (h / 2);
                            const distSq = dx * dx + dy * dy;
                            const vignette = Math.max(0.4, 1.0 - distSq * 0.45);

                            data[destIdx] = Math.max(0, Math.min(255, r * vignette));
                            data[destIdx + 1] = Math.max(0, Math.min(255, g * vignette));
                            data[destIdx + 2] = Math.max(0, Math.min(255, b * vignette));
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                }

                // Transition previews are handled by per-clip transition overlay,
                // not by global effect canvas rendering.

                if (activeCanvasMode === 'rgb-split') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;
                    const w = canvas.width;
                    const h = canvas.height;
                    const amount = Math.max(1, rgbSplitAmount || 12);
                    const shift = Math.round(amount * 0.5);

                    const tempBuffer = new Uint8ClampedArray(data);

                    for (let y = 0; y < h; y++) {
                        for (let x = 0; x < w; x++) {
                            const destIdx = (y * w + x) * 4;

                            // Shift red channel to the left, blue channel to the right
                            const rx = Math.max(0, Math.min(w - 1, x - shift));
                            const bx = Math.max(0, Math.min(w - 1, x + shift));

                            data[destIdx] = tempBuffer[(y * w + rx) * 4];       // Red
                            data[destIdx + 2] = tempBuffer[(y * w + bx) * 4 + 2]; // Blue
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                }

                if (activeCanvasMode === 'film-grain') {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const data = imageData.data;
                    const opacity = typeof filmGrainOpacity !== 'undefined' ? filmGrainOpacity : 0.4;
                    const grainRange = opacity * 40;

                    for (let i = 0; i < data.length; i += 4) {
                        const grain = (Math.random() - 0.5) * grainRange;
                        data[i] = Math.max(0, Math.min(255, data[i] + grain));
                        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
                        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
                    }
                    ctx.putImageData(imageData, 0, 0);
                }

                if (activeCanvasMode === 'motion-tracking') {
                    const currentFrame = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    if (previousFrameRef.current) {
                        const currentData = currentFrame.data;
                        const prevData = previousFrameRef.current.data;
                        const step = 80;
                        for (let y = 0; y < canvas.height; y += step) {
                            for (let x = 0; x < canvas.width; x += step) {
                                const idx = (y * canvas.width + x) * 4;
                                const motion = Math.abs(currentData[idx] - prevData[idx]) + Math.abs(currentData[idx + 1] - prevData[idx + 1]) + Math.abs(currentData[idx + 2] - prevData[idx + 2]);
                                if (motion > 70) {
                                    ctx.fillStyle = `rgba(255, 0, 0, ${Math.min(0.8, motion / 255)})`;
                                    ctx.beginPath();
                                    ctx.arc(x, y, 10, 0, Math.PI * 2);
                                    ctx.fill();
                                }
                            }
                        }
                    }
                    previousFrameRef.current = currentFrame;
                }
            }

            if (isPlaying) {
                greenScreenAnimationRef.current = requestAnimationFrame(drawGreenScreen);
            }
        };

        drawGreenScreen();

        return () => {
            if (greenScreenAnimationRef.current !== null) {
                cancelAnimationFrame(greenScreenAnimationRef.current);
                greenScreenAnimationRef.current = null;
            }
        };
    }, [
        selectedEffect,
        selectedFilter,
        isPlaying,
        activePreviewId,
        glitchIntensity,
        overlayText,
        shakeStrength,
        rgbSplitAmount,
        filmGrainOpacity,
    ]);

    // Keep timeline thumbnail videos in sync with the main preview transport state.
    useEffect(() => {
        mediaItems.forEach((item) => {
            if (item.type !== 'video') return;
            const thumbVideo = thumbnailVideoRefs.current[item.id];
            if (!thumbVideo) return;

            if (isPlaying && activePreviewId === item.id) {
                thumbVideo.play().catch(() => { });
            } else {
                thumbVideo.pause();
            }
        });
    }, [isPlaying, activePreviewId, mediaItems]);

    useEffect(() => {
        if (!transitionOverlay) return;

        let raf = 0;
        const tick = () => {
            const elapsed = performance.now() - transitionOverlay.startAt;
            const p = Math.min(1, elapsed / transitionOverlay.durationMs);
            setTransitionProgress(p);

            // Smoothly advance timeline progress (redline) during transition
            const fromItem = mediaItems.find((item: any) => item.id === transitionOverlay.fromId);
            if (fromItem) {
                const timeBefore = getClipGlobalStart(transitionOverlay.fromId);
                const durationA = getEffectiveDurationForItem(fromItem);
                const boundaryTime = timeBefore + durationA;
                const totalDuration = getTotalEffectiveDuration();

                const transitionDurationSec = transitionOverlay.durationMs / 1000;
                const currentTransitionTime = p * transitionDurationSec;
                const globalTime = boundaryTime + currentTransitionTime;
                const progressPercentage = (globalTime / (totalDuration || 1)) * 100;
                setProgress(Math.min(progressPercentage, 100) || 0);
            }

            if (p < 1) {
                raf = requestAnimationFrame(tick);
            } else {
                // Transition preview finished - update to the next clip
                console.log("✅ [TRANSITIONS] Preview animation completed for transition:", transitionOverlay.type);
                console.log("📹 [PLAYBACK] Switching to next clip after transition, isPlaying:", isPlaying);

                // Store transition duration as a pending seek offset for the incoming clip
                pendingTransitionSeekRef.current = {
                    clipId: transitionOverlay.toId,
                    seekTime: transitionOverlay.durationMs / 1000,
                };

                setActivePreviewId(transitionOverlay.toId);
                setTransitionOverlay(null);
                setTransitionProgress(0);

                // Ensure playback continues on the next clip
                if (isPlaying) {
                    setTimeout(() => {
                        if (videoRef.current) {
                            console.log("📹 [PLAYBACK] Resuming playback on next clip");
                            safePlay(videoRef.current);
                        }
                    }, 50);
                }
            }
        };

        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [transitionOverlay, isPlaying, mediaItems, getClipGlobalStart, getEffectiveDurationForItem, getTotalEffectiveDuration, safePlay]);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        let progressInterval: ReturnType<typeof setInterval>;
        const activeItem = mediaItems.find(i => i.id === activePreviewId);

        if (isPlaying && activeItem?.type === 'image') {
            let seekOffsetMs = 0;
            if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === activePreviewId) {
                seekOffsetMs = pendingTransitionSeekRef.current.seekTime * 1000;
                pendingTransitionSeekRef.current = null; // Clear it
            }

            const startTime = Date.now() - seekOffsetMs;
            const imageDuration = Math.max(0, (activeItem.duration || 3) * 1000 - seekOffsetMs);

            progressInterval = setInterval(() => {
                const elapsed = Date.now() - startTime;
                const activeIndex = mediaItems.findIndex(i => i.id === activePreviewId);
                const timeBefore = mediaItems.slice(0, activeIndex).reduce((acc, item) => acc + item.duration, 0);
                const totalDuration = mediaItems.reduce((acc, item) => acc + item.duration, 0);

                const globalTime = timeBefore + Math.min(elapsed / 1000, activeItem.duration);
                const p = (globalTime / (totalDuration || 1)) * 100;
                setProgress(Math.min(p, 100) || 0);
                const localProgress = Math.min(1, (elapsed / 1000) / Math.max(0.01, activeItem.duration));
                setKeyframeProgress(localProgress);
            }, 100);

            timer = setTimeout(() => {
                playNextMedia(activeItem.id);
            }, imageDuration);
        }
        return () => {
            clearTimeout(timer);
            if (progressInterval) clearInterval(progressInterval);
        };
    }, [isPlaying, activePreviewId, mediaItems, playNextMedia]);

    useEffect(() => {
        if (location.state && typeof location.state === 'object') {
            const state = location.state as any;
            const { initialMedia, initialAudio } = state;

            if (initialMedia && (initialMedia.file || initialMedia.preview)) {
                const preview = initialMedia.file
                    ? URL.createObjectURL(initialMedia.file)
                    : initialMedia.preview;

                if (initialMedia.file && preview) {
                    createdPreviewUrlsRef.current.push(preview);
                }

                const initialType = initialMedia.type || 'video' as const;
                getMediaDurationFromPreview(preview, initialType).then((resolvedDuration) => {
                    const newItem = {
                        id: 'initial',
                        file: initialMedia.file || null,
                        preview,
                        type: initialType,
                        duration: resolvedDuration,
                    };
                    setMediaItems([newItem]);
                    setActivePreviewId('initial');
                    // Initialize undo history with initial state
                    setHistory([JSON.stringify([newItem])]);
                    setHistoryIndex(0);
                });
            }

            if (initialAudio && initialAudio.file) {
                setAudioTracks([{
                    id: 'initial-audio',
                    name: initialAudio.name,
                    type: initialAudio.type || 'direct',
                    file: initialAudio.file
                }]);
            }
        }
    }, []);

    // -- Effects --
    useEffect(() => {
        const style = editingStyles.find(s => s.id === selectedStyle);
        if (style) {
            if (style.ratio) {
                const preset = PRESET_RATIOS[style.ratio];
                if (preset) applyAspectRatio(preset.width, preset.height, preset.name);
            }
            // Auto-set standard FPS based on style if needed
            if (style.id === 'youtube') setFps(60);
            else setFps(30);
        }
    }, [selectedStyle]);



    const getPreviewCssFilter = () => {
        if (selectedEffect === 'blur') return `blur(${blurAmount}px)`;
        if (selectedEffect === 'color-correction') return `brightness(${brightness}) contrast(${contrast}) saturate(${saturation})`;
        if (selectedEffect === 'motion-blur') return `blur(${motionBlurAmount}px) brightness(1.05)`;
        if (selectedEffect === 'rgb-split') return `contrast(1.2) saturate(1.3)`;
        if (selectedEffect === 'film-grain') return 'contrast(1.05) saturate(1.1)';
        if (selectedEffect === 'flash-effect') return 'brightness(1.4) contrast(1.15)';
        if (selectedEffect === 'smooth-zoom') return 'contrast(1.1)';
        if (selectedEffect === 'velocity') return 'saturate(1.1)';
        if (selectedEffect === 'glitch') return 'contrast(1.1) saturate(1.25)';
        return 'none';
    };

    const getPreviewFilterCss = () => {
        if (selectedEffect === 'black-white') return 'grayscale(1)';
        if (selectedEffect === 'cinematic') return 'contrast(1.4) brightness(1.1) saturate(1.2)';
        if (selectedEffect === 'warm') return 'sepia(0.22) saturate(1.15) hue-rotate(-10deg)';
        if (selectedEffect === 'cool') return 'saturate(1.08) hue-rotate(18deg)';
        if (selectedEffect === 'sepia') return 'sepia(1)';
        if (selectedEffect === 'hdr') return 'contrast(1.6) brightness(1.2) saturate(1.4)';
        if (selectedEffect === 'vivid') return 'contrast(1.3) brightness(1.1) saturate(2.5)';

        if (selectedFilter === 'black-white') return 'grayscale(1) contrast(1.15)';
        if (selectedFilter === 'cinematic') return 'contrast(1.45) brightness(1.1) saturate(1.25)';
        if (selectedFilter === 'moody') return 'contrast(1.2) brightness(0.95) saturate(0.95) sepia(0.08)';
        if (selectedFilter === 'warm-tone') return 'sepia(0.2) saturate(1.25) hue-rotate(-8deg) brightness(1.05)';
        if (selectedFilter === 'cool-tone') return 'saturate(1.1) hue-rotate(14deg) brightness(0.98)';
        if (selectedFilter === 'vintage') return 'sepia(0.35) contrast(0.95) brightness(1.05) saturate(0.9)';
        if (selectedFilter === 'teal-orange') return 'contrast(1.3) saturate(1.25) hue-rotate(-7deg) brightness(1.02)';
        if (selectedFilter === 'dreamy-glow') return 'contrast(0.95) saturate(1.15) brightness(1.05)';
        if (selectedFilter === 'film-look') return 'contrast(1.2) brightness(1.05) saturate(1.15)';
        if (selectedFilter === 'vhs') return 'contrast(1.15) saturate(1.2) hue-rotate(2deg) sepia(0.05)';
        if (selectedFilter === 'soft-skin') return 'brightness(1.05) saturate(1.15) contrast(0.95)';
        if (selectedFilter === 'neon-glow') return 'saturate(1.4) brightness(1.05) contrast(1.2) hue-rotate(10deg)';
        if (selectedFilter === 'hdr-pop') return 'contrast(1.55) brightness(1.15) saturate(1.45)';

        return 'none';
    };

    const getCombinedPreviewFilterCss = () => {
        const effectFilter = getPreviewCssFilter();
        const filterFilter = getPreviewFilterCss();
        if (effectFilter !== 'none' && filterFilter !== 'none') return `${effectFilter} ${filterFilter}`;
        if (effectFilter !== 'none') return effectFilter;
        if (filterFilter !== 'none') return filterFilter;
        return 'none';
    };

    const getCropInsets = () => {
        const halfW = cropWidthPct / 2;
        const halfH = cropHeightPct / 2;
        const left = Math.max(0, Math.min(100, cropCenterX - halfW));
        const right = Math.max(0, Math.min(100, 100 - (cropCenterX + halfW)));
        const top = Math.max(0, Math.min(100, cropCenterY - halfH));
        const bottom = Math.max(0, Math.min(100, 100 - (cropCenterY + halfH)));
        return { left, right, top, bottom };
    };

    const getPreviewClipPath = () => {
        const insets = getCropInsets();
        if (
            Math.abs(insets.left) < 0.001 &&
            Math.abs(insets.right) < 0.001 &&
            Math.abs(insets.top) < 0.001 &&
            Math.abs(insets.bottom) < 0.001
        ) {
            return 'none';
        }
        return `inset(${insets.top}% ${insets.right}% ${insets.bottom}% ${insets.left}%)`;
    };

    const getPreviewTransform = () => {
        const zoomScale = selectedEffect === 'zoom' ? previewZoom : selectedEffect === 'smooth-zoom' ? 1 + smoothZoomAmount * Math.sin((progress / 100) * Math.PI) : 1;
        let keyframeScale = 1;
        if (keyframeMode === 'zoom-in') {
            keyframeScale = 1 + (keyframeAmount - 1) * keyframeProgress;
        } else if (keyframeMode === 'zoom-out') {
            keyframeScale = keyframeAmount - (keyframeAmount - 1) * keyframeProgress;
        } else if (keyframeMode === 'pulse') {
            keyframeScale = 1 + (keyframeAmount - 1) * Math.sin(keyframeProgress * Math.PI);
        }

        let shakeOffset = '';
        if (selectedEffect === 'shake') {
            const t = performance.now() / 1000;
            const strength = typeof shakeStrength !== 'undefined' ? shakeStrength : 1.5;
            const x = Math.sin(t * 18) * strength * 1.2;
            const y = Math.cos(t * 14) * strength * 0.9;
            shakeOffset = ` translate(${x}px, ${y}px)`;
        }

        let rgbOffset = '';
        if (selectedEffect === 'rgb-split') {
            const offset = rgbSplitAmount;
            rgbOffset = ` translate(${Math.sin(performance.now() / 150) * offset * 0.4}px, ${Math.cos(performance.now() / 180) * offset * 0.25}px)`;
        }

        let glitchOffset = '';
        if (selectedEffect === 'glitch') {
            const t = performance.now() / 130;
            const x = Math.sin(t * 25) * 2.5;
            const y = Math.cos(t * 31) * 1.8;
            glitchOffset = ` translate(${x}px, ${y}px)`;
        }

        const baseTransform = `scale(${zoomScale * zoomToolAmount * keyframeScale}) rotate(${rotationDegrees}deg)`;
        return `${baseTransform}${shakeOffset}${rgbOffset}${glitchOffset}`;
    };

    const activeTrim = activePreviewItem && activePreviewItem.type === 'video'
        ? getTrimRangeForItem(activePreviewItem.id, activePreviewItem.duration)
        : null;

    const hasTrimApplied = activeTrim
        ? activeTrim.start > 0 || (activeTrim.end < (activePreviewItem?.duration || 0) - 0.01)
        : false;

    // -- Handlers --
    const toggleOption = (option: keyof typeof aiOptions) => {
        setAiOptions((prev) => ({ ...prev, [option]: !prev[option] }));
    };

    const copyActiveClip = () => {
        if (!activePreviewId) return;

        setMediaItems((prev) => {
            const index = prev.findIndex((item) => item.id === activePreviewId);
            if (index === -1) return prev;

            const source = prev[index];
            const nextId = Math.random().toString(36).substr(2, 9);
            const preview = source.file ? URL.createObjectURL(source.file) : source.preview;

            if (source.file) {
                createdPreviewUrlsRef.current.push(preview);
            }

            const copyItem = {
                ...source,
                id: nextId,
                preview,
            };

            const updated = [...prev];
            updated.splice(index + 1, 0, copyItem);
            saveToUndo(updated);
            selectPreviewWithTransition(nextId);
            return updated;
        });
    };

    const handleMediaImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        const newItems = await Promise.all(files.map(async file => ({
            id: Math.random().toString(36).substr(2, 9),
            file,
            preview: URL.createObjectURL(file),
            type: file.type.startsWith('video/') ? 'video' as const : 'image' as const,
            duration: await getMediaDuration(file)
        })));

        if (session?.user?.id) {
            newItems.forEach(async item => {
                const thumbnail_url = await generateThumbnail(item.file);
                supabase.from('app_uploads').insert({
                    user_id: session.user.id,
                    original_filename: item.file.name,
                    upload_type: item.type === 'video' ? 'Video' : 'Image',
                    size: `${(item.file.size / (1024 * 1024)).toFixed(2)} MB`,
                    resolution: "Unknown",
                    duration: `${item.duration.toFixed(1)}s`,
                    tool_used: "Manual Edit",
                    used_in_project: "Draft",
                    thumbnail_url
                }).then();
            });
        }

        selectPreviewWithTransition(newItems[0].id);
        setIsPlaying(false);

        // Put imported files into the Sidebar Media library, not the timeline!
        setLibraryAssets(prev => [...prev, ...newItems]);

        if (e.target) {
            e.target.value = '';
        }
    };

    const removeLibraryAsset = (id: string) => {
        setLibraryAssets(prev => {
            const item = prev.find(i => i.id === id);
            if (item) URL.revokeObjectURL(item.preview);
            const nextAssets = prev.filter(i => i.id !== id);
            if (activePreviewId === id) {
                selectPreviewWithTransition(nextAssets[0]?.id || null);
            }
            return nextAssets;
        });
    };

    const removeMediaItem = (id: string) => {
        setMediaItems(prev => {
            const item = prev.find(i => i.id === id);
            if (item) URL.revokeObjectURL(item.preview);
            const nextItems = prev.filter(i => i.id !== id);
            if (activePreviewId === id) {
                selectPreviewWithTransition(nextItems[0]?.id || null);
            }
            saveToUndo(nextItems);
            return nextItems;
        });
    };

    const handleAddAssetToTimeline = useCallback((assetId: string, newClipId: string) => {
        const asset = libraryAssets.find(a => a.id === assetId);
        if (!asset) return;

        if (asset.type === 'video' || asset.type === 'image') {
            const newClip = {
                id: newClipId,
                file: asset.file,
                preview: asset.preview,
                type: asset.type,
                duration: asset.duration,
            };
            setMediaItems(prev => {
                const updated = [...prev, newClip];
                saveToUndo(updated);
                return updated;
            });
            selectPreviewWithTransition(newClipId);
        } else if (asset.type === 'audio') {
            setAudioTracks(prev => {
                const newAudio = {
                    id: newClipId,
                    name: asset.file?.name || "Audio Track",
                    duration: asset.duration || 10,
                    type: 'direct' as const,
                    file: asset.file || undefined,
                    preview: asset.preview,
                };
                return [...prev, newAudio];
            });
        }
    }, [libraryAssets]);

    const handleReorderClips = useCallback((fromIndexOrId: number | string, toIndex: number) => {
        setMediaItems((prev) => {
            const updated = [...prev];
            let fromIdx = -1;

            if (typeof fromIndexOrId === 'number') {
                fromIdx = fromIndexOrId;
            } else {
                fromIdx = prev.findIndex((item) => item.id === fromIndexOrId);
            }

            if (fromIdx === -1 || fromIdx === toIndex) return prev;

            const [removed] = updated.splice(fromIdx, 1);
            updated.splice(toIndex, 0, removed);

            saveToUndo(updated);
            return updated;
        });
    }, [saveToUndo]);

    const handleDeleteClip = useCallback((clipId: string) => {
        setMediaItems((prev) => {
            const updated = prev.filter((item) => item.id !== clipId);
            saveToUndo(updated);

            // If the deleted clip was active, select a new active clip
            if (activePreviewId === clipId) {
                const newActiveId = updated.length > 0 ? updated[0].id : null;
                setActivePreviewId(newActiveId);
            }

            return updated;
        });
    }, [activePreviewId, saveToUndo]);

    const handleAddAudio = (type: 'extracted' | 'direct', trackIndex = 0) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = type === 'extracted' ? 'video/*' : 'audio/*';
        input.onchange = async (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (!file) {
                setShowAudioChoice(false);
                return;
            }

            if (type === 'extracted') {
                setAudioError(null);
                setExtractingAudio(true);
                try {
                    const extractedFile = await extractAudioFromVideoFile(file);
                    setAudioTracks(prev => [...prev, {
                        id: Math.random().toString(36).substr(2, 9),
                        name: extractedFile.name,
                        type,
                        file: extractedFile,
                        trackIndex
                    }]);
                } catch (error: any) {
                    setAudioError(error?.message || "Failed to extract audio from the selected video.");
                } finally {
                    setExtractingAudio(false);
                    setShowAudioChoice(false);
                }
            } else {
                setAudioTracks(prev => [...prev, {
                    id: Math.random().toString(36).substr(2, 9),
                    name: file.name,
                    type,
                    file,
                    trackIndex
                }]);
                setShowAudioChoice(false);
            }
        };
        input.click();
    };

    const removeAudioTrack = (id: string) => {
        setAudioTracks(prev => prev.filter(t => t.id !== id));
    };

    const applyTransitionForActiveClip = (transition: TransitionType) => {
        try {
            if (!activePreviewId) {
                console.warn("⚠️ [TRANSITIONS] No active clip selected");
                return;
            }

            console.log("📝 [TRANSITIONS] Applying transition to clip", {
                clipId: activePreviewId,
                transition,
                allClipTransitions: clipTransitions
            });

            // Save transition to state - this is what gets sent to the backend
            setClipTransitions((prev) => {
                const updated = { ...prev, [activePreviewId]: transition };
                console.log("✅ [TRANSITIONS] Transition saved to state", {
                    clipId: activePreviewId,
                    transition,
                    updated
                });
                return updated;
            });

            const currentIndex = mediaItems.findIndex((item) => item.id === activePreviewId);
            if (currentIndex !== -1 && currentIndex < mediaItems.length - 1) {
                // Only show preview if there's a next clip
                const nextId = mediaItems[currentIndex + 1].id;

                console.log("📺 [TRANSITIONS] Playing preview animation", {
                    from: activePreviewId,
                    to: nextId,
                    type: transition,
                    message: "Preview shows what transition will look like in final video"
                });

                setTransitionOverlay({
                    fromId: activePreviewId,
                    toId: nextId,
                    type: transition,
                    startAt: performance.now(),
                    durationMs: 1400,
                });
                setTransitionProgress(0);
            } else {
                console.log("📝 [TRANSITIONS] No preview (last clip or single clip selected)");
            }

            // Close tool panel after a brief delay to ensure state is saved
            setTimeout(() => {
                setActiveTool(null);
            }, 100);
        } catch (error) {
            console.error("❌ [TRANSITIONS] Error applying transition:", error);
        }
    };

    // ── AI Command Agent action executor ──────────────────────────────────────
    const handleCommandActions = useCallback((actions: any[]) => {
        for (const action of actions) {
            if (!action || action.type === 'unsupported') continue;

            const { type, target, capabilityId, text } = action;

            // Resolve clip indices from target string
            // target can be: "clip 1", "clip 2", "all", "selected"
            const resolveClipIds = (): string[] => {
                if (target === 'all') return mediaItems.map((m: any) => m.id);
                if (target === 'selected') return activePreviewId ? [activePreviewId] : [];
                const m = /clip\s+(\d+)/i.exec(target || '');
                if (m) {
                    const idx = parseInt(m[1], 10) - 1; // 1-based -> 0-based
                    if (mediaItems[idx]) return [mediaItems[idx].id];
                }
                // Fallback to active clip
                return activePreviewId ? [activePreviewId] : [];
            };

            const clipIds = resolveClipIds();
            if (clipIds.length === 0) {
                console.warn('[CommandAgent] No valid clip resolved for target:', target);
                continue;
            }

            switch (type) {
                case 'applyEffect':
                case 'removeEffect': {
                    const effectId = type === 'removeEffect' ? 'none' : capabilityId;
                    clipIds.forEach((id: string) => {
                        if (id === activePreviewId) {
                            // For the active clip set panel state so sync useEffect persists it
                            setSelectedEffect(effectId as any);
                        } else {
                            // Directly write into clipSettings for non-active clips
                            setClipSettings((prev: any) => ({
                                ...prev,
                                [id]: { ...(prev[id] || {}), selectedEffect: effectId }
                            }));
                        }
                    });
                    break;
                }

                case 'applyFilter':
                case 'removeFilter': {
                    const filterId = type === 'removeFilter' ? 'none' : capabilityId;
                    clipIds.forEach((id: string) => {
                        if (id === activePreviewId) {
                            setSelectedFilter(filterId as any);
                        } else {
                            setClipSettings((prev: any) => ({
                                ...prev,
                                [id]: { ...(prev[id] || {}), selectedFilter: filterId }
                            }));
                        }
                    });
                    break;
                }

                case 'addTransition': {
                    // Apply the transition from each resolved clip to its next clip
                    clipIds.forEach((id: string) => {
                        setClipTransitions((prev: any) => ({
                            ...prev,
                            [id]: capabilityId as any
                        }));
                        // If this is the active clip, show a preview animation
                        if (id === activePreviewId) {
                            const currentIndex = mediaItems.findIndex((item: any) => item.id === id);
                            if (currentIndex !== -1 && currentIndex < mediaItems.length - 1) {
                                const nextId = mediaItems[currentIndex + 1].id;
                                setTransitionOverlay({
                                    fromId: id,
                                    toId: nextId,
                                    type: capabilityId as any,
                                    startAt: performance.now(),
                                    durationMs: 1400,
                                });
                                setTransitionProgress(0);
                            }
                        }
                    });
                    break;
                }

                case 'addCaption': {
                    if (!text) break;
                    // Add a caption entry for each resolved clip
                    const newCaptions = clipIds.map((id: string) => ({
                        id: Math.random().toString(36).substr(2, 9),
                        text: text as string,
                        startTime: 0,
                        endTime: 3,
                        clipId: id,
                    }));
                    setCaptions((prev: any) => [...prev, ...newCaptions]);
                    // Switch to the captions tool so the user sees them
                    setActiveTool('captions');
                    break;
                }

                case 'selectClip': {
                    // Select the first resolved clip
                    if (clipIds[0]) {
                        setActivePreviewId(clipIds[0]);
                    }
                    break;
                }

                case 'applyTool': {
                    // Activate the matching tool panel
                    if (capabilityId) {
                        setActiveTool(capabilityId);
                        // Auto-expand the relevant inspector section
                        if (['effects', 'transitions', 'filters'].includes(capabilityId)) {
                            setExpandedSections((prev: any) => ({ ...prev, fx: true }));
                        } else if (['speed', 'trim'].includes(capabilityId)) {
                            setExpandedSections((prev: any) => ({ ...prev, speed: true }));
                        } else if (['rotate', 'zoom', 'keyframe'].includes(capabilityId)) {
                            setExpandedSections((prev: any) => ({ ...prev, transform: true }));
                        } else if (capabilityId === 'crop') {
                            setExpandedSections((prev: any) => ({ ...prev, cropping: true }));
                        } else if (capabilityId === 'volume') {
                            setExpandedSections((prev: any) => ({ ...prev, audio: true }));
                        } else if (capabilityId === 'text-tool') {
                            setExpandedSections((prev: any) => ({ ...prev, text: true }));
                        }
                    }
                    break;
                }

                default:
                    console.warn('[CommandAgent] Unhandled action type:', type);
            }
        }
    }, [mediaItems, activePreviewId, setSelectedEffect, setSelectedFilter, setClipSettings,
        setClipTransitions, setTransitionOverlay, setTransitionProgress, setCaptions,
        setActiveTool, setActivePreviewId, setExpandedSections]);
    // ────────────────────────────────────────────────────────────────────────

    const handleGenerate = () => {
        const effectSettings = {
            blurAmount,
            brightness,
            contrast,
            saturation,
            slowMotionSpeed,
            glitchIntensity,
            velocitySpeed,
            motionBlurAmount,
            shakeStrength,
            flashIntensity,
            rgbSplitAmount,
            smoothZoomAmount,
            filmGrainOpacity,
            animatedText: overlayText.trim().length > 0 ? overlayText : animatedText,
        };

        const mediaForProcessing = mediaItems
            .filter((item) => item.file)
            .map((item) => {
                const settings = clipSettings[item.id] || {};
                return {
                    id: item.id,
                    file: item.file,
                    type: item.type,
                    duration: item.duration,
                    effect: settings.selectedEffect || 'none',
                    filter: settings.selectedFilter || 'none',
                    effectSettings: {
                        blurAmount: settings.blurAmount ?? 10,
                        brightness: settings.brightness ?? 1,
                        contrast: settings.contrast ?? 1,
                        saturation: settings.saturation ?? 1,
                        slowMotionSpeed: settings.slowMotionSpeed ?? 0.25,
                        glitchIntensity: settings.glitchIntensity ?? 1,
                        velocitySpeed: settings.velocitySpeed ?? 1.5,
                        motionBlurAmount: settings.motionBlurAmount ?? 3,
                        shakeStrength: settings.shakeStrength ?? 1.5,
                        flashIntensity: settings.flashIntensity ?? 0.75,
                        rgbSplitAmount: settings.rgbSplitAmount ?? 12,
                        smoothZoomAmount: settings.smoothZoomAmount ?? 0.35,
                        filmGrainOpacity: settings.filmGrainOpacity ?? 0.4,
                    },
                    textOverlay: {
                        enabled: (settings.overlayText || '').trim().length > 0,
                        text: settings.overlayText || '',
                        stylePreset: settings.overlayTextStylePreset || 'none',
                        fontId: settings.overlayFontId || 'serif',
                        fontFamily: textFontOptions.find((f) => f.id === settings.overlayFontId)?.family || textFontOptions[0].family,
                        fontSize: settings.overlayFontSize ?? 48,
                        color: settings.overlayColor || '#FFFFFF',
                        bgEnabled: settings.overlayBgEnabled ?? false,
                        bgColorHex: settings.overlayBgColorHex || '#000000',
                        position: {
                            x: settings.overlayPosX ?? 50,
                            y: settings.overlayPosY ?? 50,
                        },
                    },
                };
            });

        const transitionPlan = mediaForProcessing.map((item, index) => ({
            index,
            transition: clipTransitions[item.id] || 'none',
        }));

        console.log("🎬 [GENERATE] Transition plan created:", {
            mediaCount: mediaForProcessing.length,
            transitionPlan: transitionPlan,
            clipTransitions: clipTransitions,
            hasTransitions: transitionPlan.some(t => t.transition !== 'none'),
        });

        const audioForProcessing = audioTracks
            .filter((track) => track.file)
            .map((track) => ({
                id: track.id,
                name: track.name,
                type: track.type,
                file: track.file,
            }));

        const editorSelections = {
            style: {
                selected: selectedStyle,
                aspectRatio: formattedRatio,
                fps,
                exportQuality,
                watermark,
            },
            effect: {
                selected: selectedEffect,
                enabled: selectedEffect !== 'none',
                settings: effectSettings,
            },
            transitions: {
                transitionPlan,
                clipTransitions,
            },
            filters: {
                enabled: selectedFilter !== 'none' || selectedEffect === 'color-correction',
                selected: selectedFilter,
                brightness,
                contrast,
                saturation,
            },
            speed: {
                enabled: Math.abs(speedValue - 1) > 0.001 || selectedEffect === 'slow-motion',
                value: speedValue,
            },
            trim: {
                enabled: Object.keys(clipTrimRanges).length > 0,
                activeClipId: activePreviewId,
                start: activePreviewId ? (clipTrimRanges[activePreviewId]?.start ?? 0) : 0,
                end: activePreviewId ? (clipTrimRanges[activePreviewId]?.end ?? null) : null,
                clipRanges: clipTrimRanges,
            },
            textOverlay: {
                enabled: overlayText.trim().length > 0,
                text: overlayText,
                stylePreset: overlayTextStylePreset || 'none',
                fontId: overlayFontId,
                fontFamily: textFontOptions.find((f) => f.id === overlayFontId)?.family || textFontOptions[0].family,
                fontSize: overlayFontSize,
                color: overlayColor,
                bgEnabled: overlayBgEnabled,
                bgColorHex: overlayBgColorHex,
                position: {
                    x: overlayPosX,
                    y: overlayPosY,
                },
            },
            rotate: {
                enabled: rotationDegrees % 360 !== 0,
                degrees: rotationDegrees,
            },
            volume: {
                muted: isMuted,
                level: isMuted ? 0 : volumeLevel,
            },
            zoom: {
                enabled: zoomToolAmount > 1.001 || selectedEffect === 'zoom',
                mode: 'in',
                amount: zoomToolAmount,
            },
            crop: {
                enabled:
                    cropWidthPct < 99.99 ||
                    cropHeightPct < 99.99 ||
                    Math.abs(cropCenterX - 50) > 0.01 ||
                    Math.abs(cropCenterY - 50) > 0.01,
                centerX: cropCenterX,
                centerY: cropCenterY,
                widthPct: cropWidthPct,
                heightPct: cropHeightPct,
            },
            keyframe: {
                enabled: keyframeMode !== 'none',
                mode: keyframeMode,
                amount: keyframeAmount,
                points:
                    keyframeMode === 'none'
                        ? []
                        : [
                            { time: 0, value: keyframeMode === 'zoom-out' ? keyframeAmount : 1 },
                            { time: 1, value: keyframeMode === 'zoom-in' ? keyframeAmount : 1 },
                        ],
            },
            aiOptions,
            prompt,
            media: {
                items: mediaForProcessing.map((item) => ({
                    id: item.id,
                    type: item.type,
                    duration: item.duration,
                    effect: item.effect,
                    filter: item.filter,
                    effectSettings: item.effectSettings,
                    textOverlay: item.textOverlay,
                })),
                count: mediaForProcessing.length,
            },
            audio: {
                tracks: audioForProcessing.map((track) => ({ id: track.id, name: track.name, type: track.type })),
                count: audioForProcessing.length,
            },
            captions: captions.map((caption) => ({
                id: caption.id,
                text: caption.text,
                startTime: caption.startTime,
                endTime: caption.endTime,
                clipId: caption.clipId,
            })),
            captionStyle: {
                fontId: captionStyle.fontId,
                fontFamily: textFontOptions.find((f) => f.id === captionStyle.fontId)?.family || 'Arial',
                fontSize: captionStyle.fontSize,
                color: captionStyle.color,
                bgEnabled: captionStyle.bgEnabled,
                bgColorHex: captionStyle.bgColorHex,
                alignment: captionStyle.alignment,
                bold: captionStyle.bold,
                italic: captionStyle.italic,
                outline: captionStyle.outline,
                posX: captionStyle.posX,
                posY: captionStyle.posY,
            },
        };

        // Debug logging for transitions
        console.log("📤 [QUICK-EDIT] Sending to processing screen:", {
            mediaCount: mediaForProcessing.length,
            transitionPlan: transitionPlan,
            clipTransitions: clipTransitions,
            editorSelectionsTransitions: editorSelections.transitions,
            hasTransitionsInPlan: transitionPlan.some(t => t.transition !== 'none'),
            hasTransitionsInClipMap: Object.values(clipTransitions).some(t => t !== 'none'),
        });

        if (session?.user?.id) {
            // Async insert, we don't await so it doesn't block navigation
            supabase.from('app_generations_history').insert({
                user_id: session.user.id,
                type: "Ai manual edit",
                title: `${mediaItems.length > 0 ? mediaItems.length + ' Media Items' : 'Quick Edit'} • ${editingStyles.find(s => s.id === selectedStyle)?.title || selectedStyle}`,
                description: `Ratio: ${formattedRatio} • FPS: ${fps} • Quality: ${exportQuality}`,
                metadata: {
                    style: selectedStyle,
                    ratio: formattedRatio,
                    fps,
                    exportQuality,
                    watermark,
                    aiOptions,
                    selectedEffect,
                    effectSettings,
                    transitionPlan,
                    editorSelections,
                }
            }).then();

            // Add to downloads table
            const activeFile = mediaItems.find((item: any) => item.id === activePreviewId)?.file || mediaItems[0]?.file;
            const thumbPromise = activeFile ? generateThumbnail(activeFile) : Promise.resolve("https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=800");

            thumbPromise.then(thumbnail_url => {
                supabase.from('app_downloads').insert({
                    user_id: session.user.id,
                    project_name: `${mediaItems.length > 0 ? mediaItems.length + ' Media Items' : 'Quick Edit'}`,
                    tool_used: "Manual Edit",
                    prompt: prompt || "Manual video editing",
                    resolution: exportQuality,
                    aspect_ratio: formattedRatio,
                    duration: "Variable",
                    file_size: "128 MB",
                    format: "MP4",
                    video_url: "",
                    thumbnail_url
                }).then();
            });
        }

        navigate(`/quick-edit/processing${location.search}`, {
            state: {
                selectedStyle,
                aspectRatio: formattedRatio,
                fps,
                exportQuality,
                watermark,
                aiOptions,
                prompt,
                selectedEffect,
                selectedFilter,
                effectSettings,
                transitionPlan,
                editorSelections,
                mediaItems: mediaForProcessing,
                audioTracks: audioForProcessing,
                selectedMusic: selectedMusic ? {
                    id: selectedMusic.id,
                    name: selectedMusic.name,
                    artist: selectedMusic.artist,
                    url: selectedMusic.url,
                    volume: selectedMusic.volume,
                    startTime: selectedMusic.startTime,
                    endTime: selectedMusic.endTime,
                    muteOriginal: selectedMusic.muteOriginal,
                    source: selectedMusic.source,
                } : null,
            },
        });
    };

    const getTransitionLayerStyle = (
        layer: 'from' | 'to',
        type: TransitionType,
        p: number
    ): React.CSSProperties => {
        const isFrom = layer === 'from';
        const base: React.CSSProperties = { opacity: 1, transform: 'none', filter: 'none' };

        if (type === 'cross-dissolve') {
            base.opacity = isFrom ? 1 - p : p;
        } else if (type === 'slide-left') {
            base.transform = isFrom ? `translateX(${-p * 100}%)` : `translateX(${(1 - p) * 100}%)`;
        } else if (type === 'slide-right') {
            base.transform = isFrom ? `translateX(${p * 100}%)` : `translateX(${-(1 - p) * 100}%)`;
        } else if (type === 'zoom-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.transform = isFrom ? `scale(${1 + p * 0.25})` : `scale(${1.25 - p * 0.25})`;
        } else if (type === 'blur-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.filter = `blur(${isFrom ? p * 10 : (1 - p) * 10}px)`;
        } else if (type === 'spin-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.transform = `rotate(${isFrom ? -120 * p : 120 * (1 - p)}deg) scale(${isFrom ? 1 - p * 0.15 : 0.85 + p * 0.15})`;
        } else if (type === 'glitch-transition') {
            const jitter = Math.sin(p * 80) * (isFrom ? 6 : 4);
            base.opacity = isFrom ? 1 - p : p;
            base.transform = `translateX(${jitter}px)`;
            base.filter = `contrast(${1.2 + p}) saturate(${1.1 + p * 0.7}) hue-rotate(${isFrom ? p * 45 : (1 - p) * 45}deg)`;
        } else if (type === 'fade-transition') {
            base.opacity = isFrom ? 1 - p : p;
        } else if (type === 'swipe-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.transform = isFrom ? `translateX(${-p * 120}%)` : `translateX(${(1 - p) * 120}%)`;
        } else if (type === 'whip-pan-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.transform = isFrom
                ? `translateX(${-200 * p}%) skewX(${p * 10}deg) scale(${1 - p * 0.12})`
                : `translateX(${200 * (1 - p)}%) skewX(${-(1 - p) * 10}deg) scale(${0.88 + p * 0.12})`;
        } else if (type === 'mask-transition') {
            const clipValue = isFrom ? `inset(0 ${p * 100}% 0 0)` : `inset(0 0 0 ${(1 - p) * 100}%)`;
            base.clipPath = clipValue;
            base.opacity = isFrom ? 1 - p * 0.5 : p;
        } else if (type === 'camera-shake-transition') {
            const shake = isFrom ? Math.sin(p * 40) * 8 * p : Math.sin((1 - p) * 40) * 8 * (1 - p);
            base.opacity = isFrom ? 1 - p : p;
            base.transform = `translate(${shake}px, ${shake / 2}px) rotate(${shake * 0.12}deg)`;
            base.filter = `contrast(${1.1 + p * 0.2})`;
        } else if (type === 'match-cut-transition') {
            base.opacity = isFrom ? 1 - p * 0.9 : p * 0.9;
            base.transform = isFrom ? 'none' : 'none';
        } else if (type === 'speed-ramp-transition') {
            base.opacity = isFrom ? 1 - p : p;
            base.transform = isFrom ? `scale(${1 + p * 0.15})` : `scale(${0.85 + p * 0.15})`;
            base.filter = `blur(${p * 4}px)`;
        } else if (type === 'flash-transition') {
            base.opacity = isFrom ? 1 - p : p;
        } else if (type === 'dip-black' || type === 'dip-white') {
            base.opacity = isFrom ? (p < 0.5 ? 1 - p * 2 : 0) : (p < 0.5 ? 0 : (p - 0.5) * 2);
        }

        return base;
    };

    return (
        <div
            className="h-[100dvh] w-full flex flex-col overflow-hidden font-sans selection:bg-purple-500/30 selection:text-white text-slate-200"
            style={{
                background: 'linear-gradient(135deg, #0B1020 0%, #1a1b2e 30%, #2d3142 60%, #3f4a67 85%, #1a1b2e 100%)',
            }}
        >
            {/* Dynamic Background Effects */}
            <div className="fixed inset-0 pointer-events-none z-0">
                <div className="absolute top-0 right-0 w-1/2 h-1/2 bg-purple-500/5 blur-[120px] rounded-full" />
                <div className="absolute bottom-0 left-0 w-1/3 h-1/3 bg-fuchsia-500/5 blur-[120px] rounded-full" />
                <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 500px rgba(11,13,31,0.95)' }} />
            </div>

            {/* Top Header */}
            <header className="h-14 flex-none border-b border-white/10 flex items-center justify-between px-4 bg-black/20 backdrop-blur-3xl z-20">
                <div className="flex items-center gap-6">
                    <button
                        onClick={() => navigate("/quick-edit/upload")}
                        className="p-1.5 hover:bg-white/5 rounded transition-colors text-slate-400 hover:text-white"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 flex justify-center">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
                        <span>{new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</span>
                        <button className="p-1 hover:bg-white/10 rounded transition-colors text-slate-400">
                            <Edit2 className="w-3 h-3" />
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-amber-400 text-[10px] font-bold px-2 py-1 bg-amber-400/10 rounded border border-amber-400/20">
                        <Star className="w-3 h-3" />
                        <span>+ {profile?.credits?.userCredits ?? '0.00'}</span>
                    </div>
                    <motion.button
                        whileHover={{ scale: 1.02, boxShadow: '0 0 20px rgba(168, 85, 247,0.2)' }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleGenerate}
                        className="relative h-9 px-6 rounded-lg flex items-center gap-2 transition-all overflow-hidden bg-gradient-to-r from-purple-600 via-fuchsia-500 to-purple-400 text-[#0B1020] cursor-pointer"
                    >
                        <motion.div
                            animate={{ opacity: [0.2, 0.4, 0.2], scale: [1, 1.1, 1] }}
                            transition={{ duration: 2, repeat: Infinity }}
                            className="absolute inset-0 bg-white/15 blur-lg"
                        />
                        <Sparkles className="w-3.5 h-3.5 relative z-10" />
                        <span className="text-[10px] font-black uppercase tracking-[0.15em] relative z-10">Generate<span className="hidden sm:inline"> Quick Edit</span></span>
                    </motion.button>
                </div>
            </header>

            {/* Main Multi-Pane Studio Area */}
            <main className="flex-1 flex flex-col overflow-hidden relative z-10">

                {/* Top Part of Workspace: Three Column Layout */}
                <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden border-b border-white/10">

                    {/* Left Column: Filmora-style panel with icon tab rail + content */}
                    <aside className="w-full md:w-[420px] flex-none flex bg-[#0B1020]/40 backdrop-blur-md overflow-hidden relative border-r border-white/10 order-2 md:order-1">

                        {/* ── Icon Tab Rail (far left, like Filmora) ── */}
                        {(() => {
                            const leftTabs = [
                                { id: 'media',       icon: Film,         label: 'Media'       },
                                { id: 'stock',       icon: Crown,        label: 'Stock Media' },
                                { id: 'audio',       icon: Music,        label: 'Audio'       },
                                { id: 'titles',      icon: Type,         label: 'Titles'      },
                                { id: 'transitions', icon: Layers,       label: 'Transitions' },
                                { id: 'effects',     icon: Sparkle,      label: 'Effects'     },
                                { id: 'filters',     icon: Palette,      label: 'Filters'     },
                                { id: 'frames',      icon: Square,       label: 'Frames'      },
                                { id: 'tools',       icon: Zap,          label: 'Tools'       },
                            ] as const;

                            return (
                                <div className="flex h-full w-full">

                                    {/* ── Narrow icon tab strip ── */}
                                    <div className="flex-none w-[72px] flex flex-col items-center gap-1 py-3 bg-[#07080f] border-r border-white/[0.06]">
                                        {leftTabs.map((tab) => {
                                            const Icon = tab.icon;
                                            const isActive = leftTab === tab.id;
                                            return (
                                                <button
                                                    key={tab.id}
                                                    onClick={() => setLeftTab(tab.id as any)}
                                                    title={tab.label}
                                                    className={`relative flex flex-col items-center justify-center gap-1 w-14 h-14 rounded-xl transition-all duration-200 group ${
                                                        isActive
                                                            ? 'bg-teal-500/15 text-teal-300'
                                                            : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
                                                    }`}
                                                >
                                                    {isActive && (
                                                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-7 bg-teal-400 rounded-r-full" />
                                                    )}
                                                    <Icon className={`w-4 h-4 transition-colors ${isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                                                    <span className={`text-[8px] font-bold uppercase tracking-wide leading-none text-center px-0.5 ${isActive ? 'text-teal-300' : 'text-slate-600 group-hover:text-slate-400'}`}>
                                                        {tab.label}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* ── Content panel ── */}
                                    <div className="flex-1 flex flex-col min-w-0 bg-[#0b0d26]">

                                        {/* Panel header */}
                                        <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/[0.06] shrink-0">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-200">
                                                {leftTab === 'media'       && 'Media Library'}
                                                {leftTab === 'titles'      && 'Titles & Text'}
                                                {leftTab === 'transitions' && 'Transitions'}
                                                {leftTab === 'effects'     && 'Visual Effects'}
                                                {leftTab === 'filters'     && 'Color Filters'}
                                                {leftTab === 'tools'       && 'Toolbox'}
                                            </span>
                                            {leftTab === 'transitions' && activePreviewId && (
                                                <span className="text-[8px] font-bold text-teal-400 bg-teal-500/10 border border-teal-500/20 rounded px-1.5 py-0.5 truncate max-w-[120px]">
                                                    {clipTransitions[activePreviewId] || 'none'}
                                                </span>
                                            )}
                                        </div>

                                        {/* ── TRANSITIONS panel ── */}
                                        {leftTab === 'transitions' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                                                {/* Active clip indicator */}
                                                <div className={`mb-3 px-2.5 py-1.5 rounded-lg text-[8px] font-bold uppercase tracking-wider text-center border ${
                                                    activePreviewId
                                                        ? 'bg-teal-500/10 border-teal-500/20 text-teal-300'
                                                        : 'bg-white/[0.03] border-white/5 text-slate-500'
                                                }`}>
                                                    {activePreviewId ? `Clip selected · drag to apply` : 'Select a clip from the timeline first'}
                                                </div>

                                                {/* Transition grid */}
                                                <div className="grid grid-cols-3 gap-2">
                                                    {[
                                                        { id: 'none',                    label: 'None',          icon: CircleOff,      color: '#94a3b8' },
                                                        { id: 'fade-transition',         label: 'Fade',          icon: Droplets,       color: '#38bdf8' },
                                                        { id: 'zoom-transition',         label: 'Zoom',          icon: ZoomIn,         color: '#a78bfa' },
                                                        { id: 'blur-transition',         label: 'Blur',          icon: Wind,           color: '#c084fc' },
                                                        { id: 'swipe-transition',        label: 'Swipe',         icon: MoveHorizontal, color: '#34d399' },
                                                        { id: 'spin-transition',         label: 'Spin',          icon: RotateCw,       color: '#fb923c' },
                                                        { id: 'whip-pan-transition',     label: 'Whip Pan',      icon: MoveRight,      color: '#f472b6' },
                                                        { id: 'glitch-transition',       label: 'Glitch',        icon: ScanLine,       color: '#f87171' },
                                                        { id: 'mask-transition',         label: 'Mask',          icon: Square,         color: '#facc15' },
                                                        { id: 'flash-transition',        label: 'Flash',         icon: Zap,            color: '#fbbf24' },
                                                        { id: 'camera-shake-transition', label: 'Shake',         icon: Vibrate,        color: '#60a5fa' },
                                                        { id: 'match-cut-transition',    label: 'Match Cut',     icon: Scissors,       color: '#4ade80' },
                                                        { id: 'speed-ramp-transition',   label: 'Speed Ramp',    icon: Gauge,          color: '#e879f9' },
                                                        { id: 'wipe-transition',         label: 'Wipe',          icon: ChevronRight,   color: '#22d3ee' },
                                                        { id: 'dissolve-transition',     label: 'Dissolve',      icon: Droplets,       color: '#a3e635' },
                                                    ].map((tr) => {
                                                        const isActive = activePreviewId && clipTransitions[activePreviewId] === tr.id;
                                                        const Icon = tr.icon;
                                                        return (
                                                            <button
                                                                key={tr.id}
                                                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); applyTransitionForActiveClip(tr.id as any); }}
                                                                type="button"
                                                                title={tr.label}
                                                                className={`relative flex flex-col items-center justify-center gap-2 h-[80px] rounded-xl border transition-all duration-200 group overflow-hidden ${
                                                                    isActive
                                                                        ? 'bg-teal-500/15 border-teal-400/60 shadow-[0_0_16px_rgba(45,212,191,0.25)] scale-[1.02]'
                                                                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 hover:-translate-y-0.5'
                                                                }`}
                                                            >
                                                                {/* glow blob behind icon */}
                                                                <div
                                                                    className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                                                                    style={{ background: `radial-gradient(circle at 50% 40%, ${tr.color}18 0%, transparent 70%)` }}
                                                                />
                                                                <Icon
                                                                    size={20}
                                                                    className="relative z-10 transition-transform duration-200 group-hover:scale-110"
                                                                    style={{ color: isActive ? '#5eead4' : tr.color }}
                                                                />
                                                                <span className={`relative z-10 text-[8px] font-bold uppercase tracking-wider text-center leading-tight px-1 line-clamp-2 ${isActive ? 'text-teal-200' : 'text-slate-400 group-hover:text-slate-200'}`}>
                                                                    {tr.label}
                                                                </span>
                                                                {isActive && (
                                                                    <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-teal-400" />
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── EFFECTS panel ── */}
                                        {leftTab === 'effects' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                                                <div className="grid grid-cols-3 gap-2">
                                                    {[
                                                        { id: 'none',            label: 'No Effect',        icon: Ban,       color: '#94a3b8' },
                                                        { id: 'fade-in',         label: 'Fade In',          icon: Sunrise,   color: '#fbbf24' },
                                                        { id: 'velocity',        label: 'Velocity',         icon: Zap,       color: '#f59e0b' },
                                                        { id: 'motion-blur',     label: 'Motion Blur',      icon: Wind,      color: '#c084fc' },
                                                        { id: 'shake',           label: 'Shake',            icon: Vibrate,   color: '#60a5fa' },
                                                        { id: 'flash-effect',    label: 'Flash',            icon: Zap,       color: '#facc15' },
                                                        { id: 'rgb-split',       label: 'RGB Split',        icon: Palette,   color: '#f472b6' },
                                                        { id: 'film-grain',      label: 'Film Grain',       icon: Film,      color: '#a78bfa' },
                                                        { id: 'soft-glow',       label: 'Soft Glow',        icon: Sparkles,  color: '#e879f9' },
                                                        { id: 'old-tv',          label: 'Old TV',           icon: Tv,        color: '#34d399' },
                                                        { id: 'slow-motion',     label: 'Slow Mo',          icon: Clock3,    color: '#38bdf8' },
                                                        { id: 'smooth-zoom',     label: 'Smooth Zoom',      icon: ZoomIn,    color: '#fb923c' },
                                                        { id: 'glitch',          label: 'Glitch',           icon: ScanLine,  color: '#f87171' },
                                                        { id: 'motion-tracking', label: 'Tracking',         icon: Crosshair, color: '#4ade80' },
                                                    ].map((eff) => {
                                                        const isActive = selectedEffect === eff.id;
                                                        const Icon = eff.icon;
                                                        return (
                                                            <button
                                                                key={eff.id}
                                                                onClick={() => setSelectedEffect(eff.id as any)}
                                                                type="button"
                                                                className={`relative flex flex-col items-center justify-center gap-2 h-[80px] rounded-xl border transition-all duration-200 group overflow-hidden ${
                                                                    isActive
                                                                        ? 'bg-purple-500/15 border-purple-400/60 shadow-[0_0_16px_rgba(168,85,247,0.25)] scale-[1.02]'
                                                                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 hover:-translate-y-0.5'
                                                                }`}
                                                            >
                                                                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{ background: `radial-gradient(circle at 50% 40%, ${eff.color}18 0%, transparent 70%)` }} />
                                                                <Icon size={20} className="relative z-10 transition-transform duration-200 group-hover:scale-110" style={{ color: isActive ? '#c084fc' : eff.color }} />
                                                                <span className={`relative z-10 text-[8px] font-bold uppercase tracking-wider text-center leading-tight px-1 line-clamp-2 ${isActive ? 'text-purple-200' : 'text-slate-400 group-hover:text-slate-200'}`}>{eff.label}</span>
                                                                {isActive && <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-purple-400" />}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── FILTERS panel ── */}
                                        {leftTab === 'filters' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                                                <div className="grid grid-cols-3 gap-2">
                                                    {[
                                                        { id: 'none',         label: 'No Filter',   icon: CircleOff,   color: '#94a3b8' },
                                                        { id: 'cinematic',    label: 'Cinematic',   icon: Clapperboard,color: '#a78bfa' },
                                                        { id: 'moody',        label: 'Moody',       icon: MoonStar,    color: '#6366f1' },
                                                        { id: 'warm-tone',    label: 'Warm',        icon: Sun,         color: '#f59e0b' },
                                                        { id: 'cool-tone',    label: 'Cool',        icon: Snowflake,   color: '#38bdf8' },
                                                        { id: 'vintage',      label: 'Vintage',     icon: Clock3,      color: '#fb923c' },
                                                        { id: 'black-white',  label: 'B&W',         icon: Contrast,    color: '#94a3b8' },
                                                        { id: 'teal-orange',  label: 'Teal+Orange', icon: Palette,     color: '#2dd4bf' },
                                                        { id: 'dreamy-glow',  label: 'Dreamy',      icon: Sparkles,    color: '#e879f9' },
                                                        { id: 'film-look',    label: 'Film Look',   icon: Film,        color: '#c084fc' },
                                                        { id: 'vhs',          label: 'VHS',         icon: Tv,          color: '#4ade80' },
                                                        { id: 'soft-skin',    label: 'Soft Skin',   icon: Smile,       color: '#f9a8d4' },
                                                        { id: 'neon-glow',    label: 'Neon',        icon: Lightbulb,   color: '#facc15' },
                                                        { id: 'hdr-pop',      label: 'HDR Pop',     icon: Aperture,    color: '#f87171' },
                                                    ].map((f) => {
                                                        const isActive = selectedFilter === f.id;
                                                        const Icon = f.icon;
                                                        return (
                                                            <button
                                                                key={f.id}
                                                                onClick={() => setSelectedFilter(f.id as any)}
                                                                type="button"
                                                                className={`relative flex flex-col items-center justify-center gap-2 h-[80px] rounded-xl border transition-all duration-200 group overflow-hidden ${
                                                                    isActive
                                                                        ? 'bg-pink-500/15 border-pink-400/60 shadow-[0_0_16px_rgba(236,72,153,0.25)] scale-[1.02]'
                                                                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 hover:-translate-y-0.5'
                                                                }`}
                                                            >
                                                                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{ background: `radial-gradient(circle at 50% 40%, ${f.color}18 0%, transparent 70%)` }} />
                                                                <Icon size={20} className="relative z-10 transition-transform duration-200 group-hover:scale-110" style={{ color: isActive ? '#f9a8d4' : f.color }} />
                                                                <span className={`relative z-10 text-[8px] font-bold uppercase tracking-wider text-center leading-tight px-1 line-clamp-2 ${isActive ? 'text-pink-200' : 'text-slate-400 group-hover:text-slate-200'}`}>{f.label}</span>
                                                                {isActive && <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-pink-400" />}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── MEDIA panel (Wondershare Filmora-style Left Column Media Pool) ── */}
                                        {leftTab === 'media' && (
                                            <div className="flex-1 flex min-h-0 overflow-hidden bg-[#07080f]">
                                                {/* Category rail */}
                                                <div className="w-[100px] flex-none flex flex-col border-r border-white/[0.05] bg-[#07080f] py-1.5 overflow-y-auto custom-scrollbar">
                                                    {[
                                                        { label: 'Project Media', active: true },
                                                        { label: 'Folder', indent: true },
                                                        { label: 'Global Media' },
                                                        { label: 'Cloud Media', indent: true },
                                                        { label: 'Audio' },
                                                        { label: 'Favorites' },
                                                    ].map(({ label, active, indent }) => (
                                                        <button
                                                            key={label}
                                                            className={`w-full text-left px-2 py-2 text-[9px] font-bold transition-colors truncate
                                                                ${active ? 'text-teal-300 bg-white/5 border-l-2 border-teal-500' : 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.03]'}
                                                                ${indent ? 'pl-4' : ''}`}
                                                        >
                                                            {label}
                                                        </button>
                                                    ))}
                                                </div>

                                                {/* Main media list area */}
                                                <div className="flex-1 min-w-0 flex flex-col bg-[#0b0d26]">
                                                    {/* Toolbar */}
                                                    <div className="h-9 flex-none flex items-center gap-1.5 px-2 border-b border-white/[0.05] bg-[#090b14]">
                                                        <button
                                                            onClick={() => mediaInputRef.current?.click()}
                                                            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-600/20 border border-teal-500/30 text-teal-300 hover:bg-teal-600/30 text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                                                        >
                                                            <Upload className="w-3 h-3" />
                                                            <span>Import</span>
                                                        </button>
                                                        <div className="flex-1" />
                                                    </div>

                                                    {/* Media content */}
                                                    <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
                                                        {libraryAssets.length === 0 ? (
                                                            <div className="flex flex-col items-center justify-center py-8">
                                                                <div
                                                                    onClick={() => mediaInputRef.current?.click()}
                                                                    className="w-16 h-16 rounded-xl bg-black/40 border border-white/[0.07] flex items-center justify-center mb-3 cursor-pointer hover:border-teal-500/40 hover:bg-teal-500/5 transition-all group"
                                                                >
                                                                    <Plus className="w-5 h-5 text-slate-500 group-hover:text-teal-400" />
                                                                </div>
                                                                <span className="text-[9px] text-slate-500 font-bold text-center">Import Media</span>
                                                            </div>
                                                        ) : (
                                                            <div className="grid grid-cols-2 gap-2">
                                                                {libraryAssets.map((item) => (
                                                                    <div
                                                                        key={item.id}
                                                                        onClick={() => selectPreviewWithTransition(item.id)}
                                                                        draggable="true"
                                                                        onDragStart={(e: any) => { e.dataTransfer.setData('clipId', item.id); }}
                                                                        className={`group relative aspect-video rounded-lg border transition-all cursor-pointer overflow-hidden bg-slate-900
                                                                            ${activePreviewId === item.id
                                                                                ? 'border-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.3)]'
                                                                                : 'border-white/[0.06] hover:border-white/20'}`}
                                                                    >
                                                                        {item.type === 'video' ? (
                                                                            <video
                                                                                ref={(el) => { thumbnailVideoRefs.current[item.id] = el; }}
                                                                                src={item.preview}
                                                                                className="w-full h-full object-cover"
                                                                                muted playsInline preload="metadata"
                                                                            />
                                                                        ) : (
                                                                            <img src={item.preview} alt="" className="w-full h-full object-cover" loading="lazy" />
                                                                        )}
                                                                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                                            <button
                                                                                onClick={(e) => { e.stopPropagation(); removeLibraryAsset(item.id); }}
                                                                                className="p-1 rounded-md bg-rose-500/80 text-white hover:bg-rose-500 transition-colors"
                                                                            >
                                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        </div>
                                                                        <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[7px] font-black text-white/70 uppercase">
                                                                            {item.type}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* ── STOCK MEDIA panel ── */}
                                        {leftTab === 'stock' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar flex flex-col gap-3 bg-[#0b0d26]">
                                                <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 mb-1">Premium Stock Media</div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    {['Nature', 'Cityscapes', 'Abstract', 'Slow Motion', 'Vlog Clips', 'Intro Backgrounds'].map((c) => (
                                                        <div key={c} className="group relative aspect-video rounded-xl bg-slate-900 border border-white/5 overflow-hidden flex flex-col justify-end p-2 cursor-pointer hover:border-teal-500/40">
                                                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                                                            <span className="relative z-10 text-[9px] font-bold text-white uppercase">{c}</span>
                                                            <span className="relative z-10 text-[7px] text-teal-400 font-mono font-medium">Free stock</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── AUDIO library panel ── */}
                                        {leftTab === 'audio' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar flex flex-col gap-3 bg-[#0b0d26]">
                                                <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 mb-1">Audio & Sound FX</div>
                                                <div className="flex flex-col gap-2">
                                                    {[
                                                        { name: 'Upbeat Summer Pop', dur: '2:45', mood: 'Cheerful' },
                                                        { name: 'Cinematic Ambient Pad', dur: '4:12', mood: 'Atmospheric' },
                                                        { name: 'Lo-Fi Chill Beats', dur: '3:10', mood: 'Relaxed' },
                                                        { name: 'Tech Sound FX Pack', dur: '0:18', mood: 'Short' },
                                                    ].map((track) => (
                                                        <div key={track.name} className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.05] transition-colors cursor-pointer group">
                                                            <div className="min-w-0">
                                                                <div className="text-[10px] font-bold text-slate-200 truncate group-hover:text-white">{track.name}</div>
                                                                <div className="text-[8px] text-slate-500">{track.mood}</div>
                                                            </div>
                                                            <span className="text-[8px] font-mono text-slate-400">{track.dur}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── FRAMES panel ── */}
                                        {leftTab === 'frames' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar flex flex-col gap-3 bg-[#0b0d26]">
                                                <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 mb-1">Select a Video Frame Overlay</div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    {[
                                                        { id: 'none', label: 'No Frame', desc: 'Original Clean look' },
                                                        { id: 'neon', label: 'Neon Glow', desc: 'Vibrant neon borders' },
                                                        { id: 'polaroid', label: 'Retro Polaroid', desc: 'Classic white polaroid border' },
                                                        { id: 'vignette', label: 'Vignette', desc: 'Soft shadow edges' },
                                                        { id: 'cinematic', label: 'Cinematic Bars', desc: 'Wide cinema crop' },
                                                        { id: 'vhs', label: 'VHS Record', desc: 'Vintage recording HUD' },
                                                        { id: 'hud', label: 'Future Tech', desc: 'Sci-fi holographic HUD' },
                                                    ].map((frame) => {
                                                        const isSelected = selectedFrameId === frame.id || (frame.id === 'none' && !selectedFrameId);
                                                        return (
                                                            <button
                                                                key={frame.id}
                                                                onClick={() => {
                                                                    setSelectedFrameId(frame.id === 'none' ? null : frame.id);
                                                                }}
                                                                className={`relative flex flex-col items-start p-2.5 rounded-xl border text-left transition-all duration-200 group overflow-hidden ${
                                                                    isSelected
                                                                        ? 'bg-purple-500/10 border-purple-500/60 shadow-[0_0_10px_rgba(168,85,247,0.15)]'
                                                                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20'
                                                                }`}
                                                            >
                                                                <span className="text-[9px] font-bold text-slate-200 uppercase tracking-wider">{frame.label}</span>
                                                                <span className="text-[7px] text-slate-500 leading-tight mt-0.5">{frame.desc}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── TITLES panel ── */}
                                        {leftTab === 'titles' && (
                                            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                                                <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 mb-2">Text Styles</div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    {['Modern', 'Cinematic', 'Neon', 'Retro', 'Comic', 'Elegant'].map((style) => (
                                                        <button key={style} onClick={() => setActiveTool('text-tool')} className="flex items-center justify-center h-12 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.07] hover:border-white/20 transition-all group">
                                                            <span className="text-[9px] font-bold text-slate-400 group-hover:text-slate-200 uppercase tracking-wider">{style}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* ── TOOLS panel ── */}
                                        {leftTab === 'tools' && (
                                            <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
                                                {activeTool ? (
                                                    <div className="space-y-3">
                                                        <button
                                                            onClick={() => setActiveTool(null)}
                                                            className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-[9px] font-black uppercase tracking-wider text-slate-300 transition-all flex items-center gap-1 cursor-pointer"
                                                        >
                                                            ← Back to Tools
                                                        </button>
                                                        <div className="p-3 bg-black/40 rounded-xl border border-white/5 shadow-inner">
                                                            <ToolInspector
                                                                velocitySpeed={velocitySpeed} setVelocitySpeed={setVelocitySpeed}
                                                                motionBlurAmount={motionBlurAmount} setMotionBlurAmount={setMotionBlurAmount}
                                                                shakeStrength={shakeStrength} setShakeStrength={setShakeStrength}
                                                                flashIntensity={flashIntensity} setFlashIntensity={setFlashIntensity}
                                                                rgbSplitAmount={rgbSplitAmount} setRgbSplitAmount={setRgbSplitAmount}
                                                                smoothZoomAmount={smoothZoomAmount} setSmoothZoomAmount={setSmoothZoomAmount}
                                                                filmGrainOpacity={filmGrainOpacity} setFilmGrainOpacity={setFilmGrainOpacity}
                                                                overlayTextStylePreset={overlayTextStylePreset} setOverlayTextStylePreset={setOverlayTextStylePreset}
                                                                getOverlayTextEffectForPreset={getOverlayTextEffectForPreset}
                                                                activeTool={activeTool} setActiveTool={setActiveTool}
                                                                selectedFilter={selectedFilter} setSelectedFilter={setSelectedFilter}
                                                                selectedEffect={selectedEffect} setSelectedEffect={setSelectedEffect}
                                                                blurAmount={blurAmount} setBlurAmount={setBlurAmount}
                                                                brightness={brightness} setBrightness={setBrightness}
                                                                contrast={contrast} setContrast={setContrast}
                                                                saturation={saturation} setSaturation={setSaturation}
                                                                slowMotionSpeed={slowMotionSpeed} setSlowMotionSpeed={setSlowMotionSpeed}
                                                                glitchIntensity={glitchIntensity} setGlitchIntensity={setGlitchIntensity}
                                                                animatedText={animatedText} setAnimatedText={setAnimatedText}
                                                                overlayText={overlayText} setOverlayText={setOverlayText}
                                                                overlayFontId={overlayFontId} setOverlayFontId={setOverlayFontId}
                                                                overlayFontSize={overlayFontSize} setOverlayFontSize={setOverlayFontSize}
                                                                overlayColor={overlayColor} setOverlayColor={setOverlayColor}
                                                                overlayPosX={overlayPosX} setOverlayPosX={setOverlayPosX}
                                                                overlayPosY={overlayPosY} setOverlayPosY={setOverlayPosY}
                                                                overlayBgEnabled={overlayBgEnabled} setOverlayBgEnabled={setOverlayBgEnabled}
                                                                overlayBgColorHex={overlayBgColorHex} setOverlayBgColorHex={setOverlayBgColorHex}
                                                                isTextPlacementMode={isTextPlacementMode} setIsTextPlacementMode={setIsTextPlacementMode}
                                                                clipTransitions={clipTransitions} applyTransitionForActiveClip={applyTransitionForActiveClip}
                                                                speedValue={speedValue} setSpeedValue={setSpeedValue}
                                                                activePreviewId={activePreviewId} activePreviewItem={activePreviewItem}
                                                                getTrimRangeForItem={getTrimRangeForItem}
                                                                clipTrimRanges={clipTrimRanges} setClipTrimRanges={setClipTrimRanges}
                                                                rotationDegrees={rotationDegrees} setRotationDegrees={setRotationDegrees}
                                                                volumeLevel={volumeLevel} setVolumeLevel={setVolumeLevel}
                                                                isMuted={isMuted} setIsMuted={setIsMuted}
                                                                cropWidthPct={cropWidthPct} setCropWidthPct={setCropWidthPct}
                                                                cropHeightPct={cropHeightPct} setCropHeightPct={setCropHeightPct}
                                                                cropCenterX={cropCenterX} setCropCenterX={setCropCenterX}
                                                                cropCenterY={cropCenterY} setCropCenterY={setCropCenterY}
                                                                zoomToolAmount={zoomToolAmount} setZoomToolAmount={setZoomToolAmount}
                                                                keyframeMode={keyframeMode} setKeyframeMode={setKeyframeMode}
                                                                keyframeAmount={keyframeAmount} setKeyframeAmount={setKeyframeAmount}
                                                                videoRef={videoRef}
                                                                captions={captions} setCaptions={setCaptions}
                                                                currentCaption={currentCaption} setCurrentCaption={setCurrentCaption}
                                                                captionLanguage={captionLanguage} setCaptionLanguage={setCaptionLanguage}
                                                                captionStyle={captionStyle} setCaptionStyle={setCaptionStyle}
                                                                captionStylePreset={captionStylePreset} setCaptionStylePreset={setCaptionStylePreset}
                                                                isCaptionPlacementMode={isCaptionPlacementMode} setIsCaptionPlacementMode={setIsCaptionPlacementMode}
                                                                handleAutoCaption={handleAutoCaption}
                                                                isAutoCapturing={isAutoCapturing} autoCaptionStatus={autoCaptionStatus}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        {/* AI Settings Switches */}
                                                        <div>
                                                            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Smart Auto Features</span>
                                                            <div className="grid grid-cols-2 gap-1.5">
                                                                {[
                                                                    { id: 'subtitles', label: 'Subtitles', icon: Layers, color: 'text-fuchsia-400' },
                                                                    { id: 'autoCuts', label: 'Auto-Cuts', icon: Trash2, color: 'text-red-400' },
                                                                    { id: 'backgroundMusic', label: 'Music', icon: Music, color: 'text-amber-400' },
                                                                    { id: 'faceTracking', label: 'Tracking', icon: Monitor, color: 'text-emerald-400' },
                                                                ].map((opt) => (
                                                                    <div key={opt.id} className="flex items-center justify-between p-1.5 rounded bg-white/[0.03] border border-white/5 hover:bg-white/5 transition-all">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <opt.icon className={`w-3 h-3 ${opt.color}`} />
                                                                            <span className="text-[8px] font-bold text-slate-300">{opt.label}</span>
                                                                        </div>
                                                                        <Switch
                                                                            checked={aiOptions[opt.id as keyof typeof aiOptions]}
                                                                            onCheckedChange={() => toggleOption(opt.id as keyof typeof aiOptions)}
                                                                            className="scale-50 data-[state=checked]:bg-purple-500"
                                                                        />
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        {/* Quick Tools Grid */}
                                                        <div>
                                                            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Creative Quick Tools</span>
                                                            <QuickToolsGrid
                                                                QUICK_TOOLS={QUICK_TOOLS}
                                                                activeTool={activeTool}
                                                                setActiveTool={(toolId: string) => { setActiveTool(toolId); }}
                                                                copyActiveClip={copyActiveClip}
                                                                setExpandedSections={setExpandedSections}
                                                            />
                                                        </div>
                                                        {/* Canvas Format */}
                                                        <div>
                                                            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Canvas Format</span>
                                                            <div className="grid grid-cols-1 gap-3">
                                                                <AspectRatioCard label="YouTube" ratio="16:9" icon={MonitorPlay} description="Best for YouTube & Desktop" isSelected={aspectRatio.name === 'YouTube'} onClick={() => applyAspectRatio(16, 9, 'YouTube')} />
                                                                <AspectRatioCard label="Instagram" ratio="9:16" icon={Smartphone} description="Reels, Shorts & TikTok" isSelected={aspectRatio.name === 'Instagram'} onClick={() => applyAspectRatio(9, 16, 'Instagram')} />
                                                                <AspectRatioCard label="Square" ratio="1:1" icon={Square} description="Instagram Posts" isSelected={aspectRatio.name === 'Square'} onClick={() => applyAspectRatio(1, 1, 'Square')} />
                                                                <AspectRatioCard label="Custom" ratio="Custom" icon={SlidersHorizontal} description={aspectRatio.name === 'Custom' ? `${aspectRatio.width} × ${aspectRatio.height}` : "Width × Height"} isSelected={aspectRatio.name === 'Custom'} onClick={() => setIsCustomFrameOpen(true)} />
                                                            </div>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        )}

                                    </div>{/* end content panel */}
                                </div>
                            );
                        })()}

                    </aside>

                    {/* Center Column: Video Monitor */}
                    <section className="flex-1 flex flex-col bg-black/15 relative overflow-hidden order-1 md:order-2">
                        <div className="absolute inset-0 pointer-events-none z-0">
                            <div className="absolute inset-0 opacity-[0.02]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
                        </div>

                        {/* Video Canvas Container */}
                        <div className="flex-1 relative p-4 flex items-center justify-center overflow-hidden z-10">
                            <motion.div
                                ref={previewFrameRef}
                                layout
                                style={{
                                    aspectRatio: getRatioValue(),
                                    width: getRatioValue() > 1 ? '100%' : 'auto',
                                    height: getRatioValue() > 1 ? 'auto' : '100%',
                                    maxWidth: '100%',
                                    maxHeight: '90%'
                                }}
                                onClick={(e) => {
                                    if (!previewFrameRef.current) return;
                                    const rect = previewFrameRef.current.getBoundingClientRect();
                                    const x = ((e.clientX - rect.left) / rect.width) * 100;
                                    const y = ((e.clientY - rect.top) / rect.height) * 100;
                                    if (isTextPlacementMode) {
                                        setOverlayPosX(Math.max(0, Math.min(100, x)));
                                        setOverlayPosY(Math.max(0, Math.min(100, y)));
                                        setIsTextPlacementMode(false);
                                    } else if (isCaptionPlacementMode) {
                                        setCaptionStyle(prev => ({ ...prev, posX: Math.max(0, Math.min(100, x)), posY: Math.max(0, Math.min(100, y)) }));
                                        setIsCaptionPlacementMode(false);
                                    }
                                }}
                                className={`relative rounded-xl bg-slate-950 border border-white/10 shadow-2xl overflow-hidden flex items-center justify-center transition-all ${(isTextPlacementMode || isCaptionPlacementMode) ? 'cursor-crosshair' : 'cursor-default'}`}
                            >
                                <AnimatePresence mode="wait">
                                    {activePreviewId && activePreviewItem ? (
                                        <motion.div
                                            key={`preview-${activePreviewId}`}
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.2 }}
                                            className="absolute inset-0 w-full h-full"
                                        >
                                            {activePreviewItem.type === 'video' ? (
                                                <>
                                                    <video
                                                        ref={videoRef}
                                                        key={`video-${activePreviewItem.id}`}
                                                        onTimeUpdate={handleTimeUpdate}
                                                        onEnded={() => {
                                                            if (lastTriggeredEndRef.current !== activePreviewItem.id) {
                                                                lastTriggeredEndRef.current = activePreviewItem.id;
                                                                console.log("📹 [PLAYBACK] Clip reached end in onEnded:", activePreviewItem.id);
                                                                playNextMedia(activePreviewItem.id);
                                                            }
                                                        }}
                                                        onLoadStart={() => {
                                                            console.log("📹 [PLAYBACK] onLoadStart");
                                                        }}
                                                        onLoadedMetadata={() => {
                                                            console.log("📹 [PLAYBACK] onLoadedMetadata");
                                                            if (selectedEffect === 'fade-in') setPreviewOpacity(0);
                                                            else setPreviewOpacity(1);
                                                            if (selectedEffect !== 'zoom') setPreviewZoom(1);
                                                        }}
                                                        onLoadedData={() => {
                                                            console.log("📹 [PLAYBACK] onLoadedData, videoRef.current exists:", !!videoRef.current);
                                                            // Reset current time to trim start when new video is loaded
                                                            if (videoRef.current) {
                                                                const activeItem = mediaItems.find(i => i.id === activePreviewId);
                                                                if (activeItem?.type === 'video') {
                                                                    const targetStart = getTargetStartTime(activeItem);
                                                                    const videoElement = videoRef.current;
                                                                    videoElement.currentTime = targetStart;
                                                                    console.log("📹 [PLAYBACK] Video loaded, current time set to:", targetStart, "isPlaying:", isPlaying);

                                                                    // Clear the pending seek offset once applied
                                                                    if (pendingTransitionSeekRef.current && pendingTransitionSeekRef.current.clipId === activePreviewId) {
                                                                        pendingTransitionSeekRef.current = null;
                                                                    }

                                                                    safePlay(videoElement);
                                                                } else {
                                                                    videoRef.current.currentTime = 0;
                                                                }
                                                            }
                                                        }}
                                                        onCanPlay={(e) => {
                                                            const videoElement = e.currentTarget;
                                                            console.log("📹 [PLAYBACK] onCanPlay fired, isPlaying:", isPlaying, "videoElement:", !!videoElement);
                                                            safePlay(videoElement);
                                                        }}
                                                        onSeeked={(e) => {
                                                            const videoElement = e.currentTarget;
                                                            console.log("📹 [PLAYBACK] onSeeked fired, isPlaying:", isPlaying, "paused:", videoElement.paused);
                                                            safePlay(videoElement);
                                                        }}
                                                        onError={(e) => {
                                                            console.error("📹 [PLAYBACK] Video error:", e);
                                                        }}
                                                        src={activePreviewItem.preview}
                                                        className={CANVAS_PREVIEW_EFFECTS.includes(selectedEffect) || CANVAS_PREVIEW_FILTERS.includes(selectedFilter) ? 'hidden' : 'w-full h-full object-contain'}
                                                        style={{
                                                            opacity: selectedEffect === 'fade-in' ? previewOpacity : 1,
                                                            filter: getCombinedPreviewFilterCss(),
                                                            transform: getCombinedPreviewTransform(),
                                                            clipPath: getPreviewClipPath(),
                                                            transformOrigin: 'center center',
                                                            borderRadius: `${cornerRadius}px`,
                                                        }}
                                                        muted={isMuted}
                                                        playsInline
                                                    />
                                                    {(CANVAS_PREVIEW_EFFECTS.includes(selectedEffect) || CANVAS_PREVIEW_FILTERS.includes(selectedFilter)) && (
                                                        <canvas
                                                            ref={greenScreenCanvasRef}
                                                            className="w-full h-full object-contain"
                                                            style={{
                                                                filter: getCombinedPreviewFilterCss(),
                                                                transform: getCombinedPreviewTransform(),
                                                                clipPath: getPreviewClipPath(),
                                                                transformOrigin: 'center center',
                                                                borderRadius: `${cornerRadius}px`,
                                                            }}
                                                        />
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    <img
                                                        src={activePreviewItem.preview}
                                                        className="w-full h-full object-contain"
                                                        style={{
                                                            opacity: selectedEffect === 'fade-in' ? previewOpacity : 1,
                                                            filter: getCombinedPreviewFilterCss(),
                                                            transform: getCombinedPreviewTransform(),
                                                            clipPath: getPreviewClipPath(),
                                                            transformOrigin: 'center center',
                                                            borderRadius: `${cornerRadius}px`,
                                                        }}
                                                        alt="Preview"
                                                    />
                                                </>
                                            )}
                                            {audioUrl && <audio ref={audioRef} src={audioUrl} muted={isMuted} className="hidden" />}
                                            {bgMusicUrl && <audio ref={bgMusicRef} src={bgMusicUrl} className="hidden" />}
                                            {selectedEffect === 'flash-effect' && (
                                                <div
                                                    className="absolute inset-0 pointer-events-none bg-white"
                                                    style={{
                                                        opacity: Math.min(0.5, Math.max(0, Math.sin((progress / 100) * Math.PI * 10) * 0.24 + 0.18)),
                                                        mixBlendMode: 'screen',
                                                    }}
                                                />
                                            )}
                                            {selectedEffect === 'film-grain' && (
                                                <div
                                                    className="absolute inset-0 pointer-events-none"
                                                    style={{
                                                        backgroundImage: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)',
                                                        backgroundSize: '2px 2px, 2px 2px',
                                                        opacity: 0.18,
                                                        pointerEvents: 'none',
                                                    }}
                                                />
                                            )}
                                            {selectedEffect === 'rgb-split' && (
                                                <div
                                                    className="absolute inset-0 pointer-events-none"
                                                    style={{
                                                        boxShadow: `inset 0 0 0 ${rgbSplitAmount / 5}px rgba(255,0,100,0.12), inset 0 0 0 ${rgbSplitAmount / 8}px rgba(0,255,255,0.08)`,
                                                    }}
                                                />
                                            )}
                                            {/* Animated captions preview removed */}
                                        </motion.div>
                                    ) : (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center p-6">
                                            <Video className="w-12 h-12 text-purple-400/10 animate-pulse" />
                                            <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.2em]">Source Preview Empty</span>
                                        </div>
                                    )}
                                </AnimatePresence>

                                {/* Transition overlay */}
                                {transitionOverlay && (
                                    <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
                                        {(() => {
                                            const fromItem = mediaItems.find((m) => m.id === transitionOverlay.fromId);
                                            const toItem = mediaItems.find((m) => m.id === transitionOverlay.toId);
                                            if (!fromItem || !toItem) return null;
                                            const transitionFilter = getCombinedPreviewFilterCss();
                                            const fromStyle = {
                                                ...getTransitionLayerStyle('from', transitionOverlay.type, transitionProgress),
                                                filter: transitionFilter !== 'none'
                                                    ? `${getTransitionLayerStyle('from', transitionOverlay.type, transitionProgress).filter === 'none' ? '' : `${getTransitionLayerStyle('from', transitionOverlay.type, transitionProgress).filter} `}${transitionFilter}`.trim()
                                                    : getTransitionLayerStyle('from', transitionOverlay.type, transitionProgress).filter,
                                            };
                                            const toStyle = {
                                                ...getTransitionLayerStyle('to', transitionOverlay.type, transitionProgress),
                                                filter: transitionFilter !== 'none'
                                                    ? `${getTransitionLayerStyle('to', transitionOverlay.type, transitionProgress).filter === 'none' ? '' : `${getTransitionLayerStyle('to', transitionOverlay.type, transitionProgress).filter} `}${transitionFilter}`.trim()
                                                    : getTransitionLayerStyle('to', transitionOverlay.type, transitionProgress).filter,
                                            };
                                            return (
                                                <>
                                                    <div className="absolute inset-0" style={fromStyle}>
                                                        {fromItem.type === 'video' ? <video src={fromItem.preview} className="w-full h-full object-contain" muted playsInline autoPlay loop /> : <img src={fromItem.preview} className="w-full h-full object-contain" alt="" />}
                                                    </div>
                                                    <div className="absolute inset-0" style={toStyle}>
                                                        {toItem.type === 'video' ? <video src={toItem.preview} className="w-full h-full object-contain" muted playsInline autoPlay loop /> : <img src={toItem.preview} className="w-full h-full object-contain" alt="" />}
                                                    </div>
                                                    {(transitionOverlay.type === 'dip-black' || transitionOverlay.type === 'dip-white' || transitionOverlay.type === 'flash-transition') && (
                                                        <div
                                                            className="absolute inset-0"
                                                            style={{
                                                                background: transitionOverlay.type === 'dip-white' || transitionOverlay.type === 'flash-transition' ? '#ffffff' : '#000000',
                                                                opacity: transitionOverlay.type === 'flash-transition' ? Math.max(0, 1 - Math.abs(transitionProgress - 0.5) * 4) : transitionProgress < 0.5 ? transitionProgress * 2 : (1 - transitionProgress) * 2,
                                                            }}
                                                        />
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                )}

                                {overlayText.trim().length > 0 && (
                                    <div
                                        className="absolute z-40 pointer-events-none select-none text-center"
                                        style={{
                                            left: `${overlayPosX}%`,
                                            top: `${overlayPosY}%`,
                                            transform: overlayTextStylePreset === 'motion-tracking-text'
                                                ? `translate(-50%, -50%) translateX(${Math.sin((progress / 100) * Math.PI * 2) * 12}px)`
                                                : 'translate(-50%, -50%)',
                                            maxWidth: '88%',
                                            ...getOverlayTextStylePresetCss(overlayTextStylePreset),
                                            background: overlayBgEnabled ? `${overlayBgColorHex}cc` : getOverlayTextStylePresetCss(overlayTextStylePreset).background,
                                            padding: overlayBgEnabled ? '4px 12px' : getOverlayTextStylePresetCss(overlayTextStylePreset).padding,
                                            borderRadius: overlayBgEnabled ? '6px' : getOverlayTextStylePresetCss(overlayTextStylePreset).borderRadius,
                                        }}
                                    >
                                        {overlayText}
                                    </div>
                                )}

                                {/* Render Frame Overlay */}
                                {selectedFrameId && (
                                    <div className="absolute inset-0 pointer-events-none z-40 w-full h-full flex flex-col justify-between">
                                        {/* Polaroid Frame */}
                                        {selectedFrameId === 'polaroid' && (
                                            <div className="absolute inset-0 border-[16px] border-slate-100 border-b-[48px] shadow-[inset_0_4px_10px_rgba(0,0,0,0.3)] flex items-end justify-center pb-2">
                                                <span className="font-sans font-bold text-[8px] text-slate-700 tracking-widest uppercase">MEMORIES</span>
                                            </div>
                                        )}

                                        {/* Neon Glow Frame */}
                                        {selectedFrameId === 'neon' && (
                                            <div className="absolute inset-0 border-2 border-purple-500 shadow-[inset_0_0_30px_rgba(168,85,247,0.6)] animate-pulse" />
                                        )}

                                        {/* Vignette Frame */}
                                        {selectedFrameId === 'vignette' && (
                                            <div className="absolute inset-0 shadow-[inset_0_0_100px_rgba(0,0,0,0.95)]" />
                                        )}

                                        {/* Cinematic Bars */}
                                        {selectedFrameId === 'cinematic' && (
                                            <div className="absolute inset-0 border-y-[32px] border-black" />
                                        )}

                                        {/* VHS Record Frame */}
                                        {selectedFrameId === 'vhs' && (
                                            <div className="absolute inset-0 border border-white/20 p-3 flex flex-col justify-between select-none">
                                                <div className="flex justify-between font-mono text-[8px] text-white/80 drop-shadow-md">
                                                    <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> REC</span>
                                                    <span>SP 0:00:00</span>
                                                </div>
                                                <div className="flex justify-between font-mono text-[8px] text-white/80 drop-shadow-md">
                                                    <span>100%</span>
                                                    <span>12 OCT 1998</span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Futuristic HUD Frame */}
                                        {selectedFrameId === 'hud' && (
                                            <div className="absolute inset-0 border border-cyan-500/20 p-3 flex flex-col justify-between select-none">
                                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 border border-cyan-500/40 rounded-full flex items-center justify-center">
                                                    <div className="w-1 h-1 bg-cyan-400 rounded-full" />
                                                </div>
                                                <div className="flex justify-between font-mono text-[7px] text-cyan-400/80 drop-shadow">
                                                    <span>SYS STATUS: ACTIVE</span>
                                                    <span>LOCK_ON: AUTO</span>
                                                </div>
                                                <div className="flex justify-between font-mono text-[7px] text-cyan-400/80 drop-shadow">
                                                    <span>ZOOM: 1.5X</span>
                                                    <span>ALT: 420m</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Read Line — sweeps across the preview in sync with video playback */}
                                {showReadLine && (
                                    <div
                                        className="absolute z-[45] pointer-events-none"
                                        style={
                                            readLineDirection === 'horizontal'
                                                ? {
                                                    top: `${readLinePosition}%`,
                                                    left: 0,
                                                    right: 0,
                                                    height: '2px',
                                                    background: 'linear-gradient(90deg, transparent 0%, rgba(168, 85, 247,0.9) 20%, rgba(168, 85, 247,1) 50%, rgba(168, 85, 247,0.9) 80%, transparent 100%)',
                                                    boxShadow: '0 0 8px rgba(168, 85, 247,0.7), 0 0 24px rgba(168, 85, 247,0.25)',
                                                }
                                                : {
                                                    left: `${readLinePosition}%`,
                                                    top: 0,
                                                    bottom: 0,
                                                    width: '2px',
                                                    background: 'linear-gradient(180deg, transparent 0%, rgba(168, 85, 247,0.9) 20%, rgba(168, 85, 247,1) 50%, rgba(168, 85, 247,0.9) 80%, transparent 100%)',
                                                    boxShadow: '0 0 8px rgba(168, 85, 247,0.7), 0 0 24px rgba(168, 85, 247,0.25)',
                                                }
                                        }
                                    />
                                )}

                                {/* Caption overlay — visible when a caption is active at current playback time */}
                                {currentCaption && (
                                    <div
                                        className="absolute z-[50] pointer-events-none select-none"
                                        style={{
                                            left: `${captionStyle.posX}%`,
                                            top: `${captionStyle.posY}%`,
                                            transform: 'translate(-50%, -50%)',
                                            fontFamily: textFontOptions.find((f) => f.id === captionStyle.fontId)?.family || textFontOptions[0].family,
                                            fontSize: `${captionStyle.fontSize}px`,
                                            color: captionStyle.color,
                                            background: captionStyle.bgEnabled ? `${captionStyle.bgColorHex}cc` : 'transparent',
                                            textAlign: captionStyle.alignment,
                                            fontWeight: captionStyle.bold ? 700 : 400,
                                            fontStyle: captionStyle.italic ? 'italic' : 'normal',
                                            WebkitTextStroke: captionStyle.outline ? '1px rgba(0,0,0,0.8)' : undefined,
                                            padding: captionStyle.bgEnabled ? '4px 12px' : undefined,
                                            borderRadius: captionStyle.bgEnabled ? '6px' : undefined,
                                            maxWidth: '88%',
                                            textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                                            whiteSpace: 'pre-wrap',
                                        }}
                                    >
                                        {currentCaption.text}
                                    </div>
                                )}

                                {/* HUD Overlay Badges */}
                                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-40 max-w-[80%]">
                                    {Math.abs(speedValue - 1) > 0.001 && <div className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/30 text-[8px] font-black uppercase text-purple-200">Speed {speedValue.toFixed(2)}x</div>}
                                    {hasTrimApplied && activePreviewId && <div className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-[8px] font-black uppercase text-emerald-200">Trimmed</div>}
                                    {rotationDegrees % 360 !== 0 && <div className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/30 text-[8px] font-black uppercase text-fuchsia-200">Rotated {rotationDegrees}°</div>}
                                    {isMuted && <div className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-400/30 text-[8px] font-black uppercase text-red-200">Muted</div>}
                                    {zoomToolAmount > 1.001 && <div className="px-1.5 py-0.5 rounded bg-yellow-500/20 border border-yellow-400/30 text-[8px] font-black uppercase text-yellow-200">Zoom {zoomToolAmount.toFixed(2)}x</div>}
                                </div>

                            </motion.div>
                        </div>

                        {/* Video Player Transport Bar */}
                        <div className="h-12 border-t border-white/10 bg-black/35 flex items-center justify-between px-6 z-10 flex-none select-none">
                            {/* Timeline Time Code display */}
                            <div className="font-mono text-[10px] text-slate-400 tracking-wider">
                                {activePreviewId && activePreviewItem ? (
                                    <span>
                                        00:00:
                                        {Math.floor((progress * activePreviewItem.duration) / 100).toString().padStart(2, '0')}
                                        :
                                        {Math.floor((progress * fps) % fps).toString().padStart(2, '0')}
                                    </span>
                                ) : (
                                    <span>00:00:00:00</span>
                                )}
                            </div>

                            {/* Hardware Transport Deck buttons */}
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={undo}
                                    disabled={historyIndex <= 0}
                                    className="p-1 text-slate-500 hover:text-white disabled:opacity-20 transition-colors"
                                >
                                    <Undo2 className="w-4 h-4" />
                                </button>

                                <button
                                    onClick={() => {
                                        setIsPlaying(false);
                                        setProgress(0);
                                        setReadLinePosition(0);
                                        // Go back to first clip
                                        const firstId = mediaItems[0]?.id ?? null;
                                        if (firstId) setActivePreviewId(firstId);
                                        // Reset video to trim start
                                        if (videoRef.current) {
                                            const firstItem = mediaItems[0];
                                            if (firstItem?.type === 'video') {
                                                const trim = getTrimRangeForItem(firstItem.id, firstItem.duration);
                                                videoRef.current.currentTime = trim.start;
                                                videoRef.current.pause();
                                            }
                                        }
                                        if (audioRef.current) {
                                            audioRef.current.currentTime = 0;
                                            audioRef.current.pause();
                                        }
                                        if (bgMusicRef.current) {
                                            bgMusicRef.current.currentTime = 0;
                                            bgMusicRef.current.pause();
                                        }
                                    }}
                                    className="p-1 text-slate-400 hover:text-white transition-colors"
                                    title="Reset to beginning"
                                >
                                    <RefreshCw className="w-4 h-4" />
                                </button>

                                <button
                                    onClick={togglePlay}
                                    className="w-8 h-8 rounded-full bg-purple-500 flex items-center justify-center text-[#0B1020] hover:scale-105 active:scale-95 transition-all shadow-md shadow-purple-500/10"
                                >
                                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                                </button>

                                <button
                                    onClick={() => setIsMuted(!isMuted)}
                                    className="p-1 text-slate-400 hover:text-white transition-colors"
                                >
                                    {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-purple-400" />}
                                </button>

                                <button
                                    onClick={redo}
                                    disabled={historyIndex >= history.length - 1}
                                    className="p-1 text-slate-500 hover:text-white disabled:opacity-20 transition-colors"
                                >
                                    <Redo2 className="w-4 h-4" />
                                </button>

                                <div className="w-[1px] h-4 bg-white/10 mx-1" />

                                {/* Read-line toggle */}
                                <button
                                    onClick={() => setShowReadLine(v => !v)}
                                    title={showReadLine ? 'Hide Read Line' : 'Show Read Line'}
                                    className={`p-1 rounded transition-all ${showReadLine ? 'text-purple-400 bg-purple-500/15' : 'text-slate-500 hover:text-white'
                                        }`}
                                >
                                    <ScanLine className="w-4 h-4" />
                                </button>

                                {showReadLine && (
                                    <>
                                        <button
                                            onClick={() => moveReadLine(-1)}
                                            title="Move Read Line Left"
                                            className="p-1 rounded transition-all text-slate-400 hover:text-white hover:bg-white/5"
                                        >
                                            <ArrowLeft className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => moveReadLine(1)}
                                            title="Move Read Line Right"
                                            className="p-1 rounded transition-all text-slate-400 hover:text-white hover:bg-white/5"
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => setReadLineDirection(d => d === 'horizontal' ? 'vertical' : 'horizontal')}
                                            title={`Direction: ${readLineDirection}`}
                                            className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase border border-purple-500/30 text-purple-400 bg-purple-500/10 hover:bg-purple-500/20 transition-all"
                                        >
                                            {readLineDirection === 'horizontal' ? '↔' : '↕'}
                                        </button>
                                    </>
                                )}
                            </div>

                            {/* FPS & Ratio status info */}
                            <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                                {formattedRatio} • {fps} FPS
                            </div>
                        </div>

                    </section>

                    {/* Toggle Inspector Button */}
                    <div className="relative flex items-center z-50" style={{ width: 0 }}>
                        <button
                            onClick={() => setIsMediaPoolVisible(!isMediaPoolVisible)}
                            className="absolute right-0 w-6 h-12 bg-[#0B1020]/90 border border-white/10 border-r-0 rounded-l-md flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-all cursor-pointer animate-pulse"
                            title="Toggle Inspector"
                        >
                            {isMediaPoolVisible ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                        </button>
                    </div>

                    {/* Right Column: Inspector Panel (Filmora-style) */}
                    <motion.aside
                        initial={false}
                        animate={{ width: isMediaPoolVisible ? (isMobile ? '100%' : 330) : 0, opacity: isMediaPoolVisible ? 1 : 0 }}
                        className="flex-none flex flex-col border-l border-white/[0.06] overflow-hidden select-none order-3 bg-[#090b16] text-xs z-20"
                    >
                        <div className={`${isMobile ? 'w-full' : 'w-[330px]'} h-full flex flex-col min-h-0`}>
                            {/* Tab Rail Header */}
                            <div className="h-10 flex-none border-b border-white/[0.05] bg-[#07080f] flex items-center px-1 gap-1">
                                {(['video', 'audio', 'speed', 'animation'] as const).map(tab => (
                                    <button
                                        key={tab}
                                        onClick={() => setInspectorTab(tab)}
                                        className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider text-center rounded-md transition-colors ${
                                            inspectorTab === tab
                                                ? 'bg-teal-500/10 text-teal-300 border border-teal-500/20'
                                                : 'text-slate-500 hover:text-slate-300'
                                        }`}
                                    >
                                        {tab}
                                    </button>
                                ))}
                            </div>

                            {/* Sub Tabs for Video */}
                            {inspectorTab === 'video' && (
                                <div className="h-8 flex-none border-b border-white/[0.03] bg-black/10 flex items-center px-2 gap-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                    {(['basic', 'mask', 'ai-matte'] as const).map(subTab => (
                                        <button
                                            key={subTab}
                                            onClick={() => setInspectorSubTab(subTab)}
                                            className={`transition-colors relative py-1 ${
                                                inspectorSubTab === subTab
                                                    ? 'text-teal-300'
                                                    : 'hover:text-slate-200'
                                            }`}
                                        >
                                            {subTab}
                                            {inspectorSubTab === subTab && (
                                                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-400 rounded-full" />
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Main Inspector Scroll Area */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar text-slate-300">
                                
                                {/* ── VIDEO -> BASIC TAB ── */}
                                {inspectorTab === 'video' && inspectorSubTab === 'basic' && (
                                    <div className="space-y-4">
                                        
                                        {/* TRANSFORM SECTION */}
                                        <div className="border border-white/[0.05] rounded-xl bg-black/25 overflow-hidden">
                                            <div className="flex items-center justify-between px-3 py-2.5 bg-white/[0.02] border-b border-white/[0.05]">
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isTransformEnabled}
                                                        onChange={e => setIsTransformEnabled(e.target.checked)}
                                                        className="rounded border-white/20 accent-teal-500 bg-black/40 w-3 h-3 cursor-pointer"
                                                    />
                                                    <span className="font-bold text-[10px] uppercase tracking-wider text-slate-200">Transform</span>
                                                </div>
                                                <button
                                                    onClick={() => setIsTransformExpanded(!isTransformExpanded)}
                                                    className="text-slate-500 hover:text-slate-200"
                                                >
                                                    {isTransformExpanded ? <ChevronLeft className="w-3.5 h-3.5 rotate-90" /> : <ChevronLeft className="w-3.5 h-3.5 -rotate-90" />}
                                                </button>
                                            </div>

                                            {isTransformExpanded && (
                                                <div className={`p-3 space-y-3.5 ${!isTransformEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
                                                    
                                                    {/* Scale Width / Height */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                            <span>SCALE (WIDTH)</span>
                                                            <span className="font-mono text-teal-400">{(zoomToolAmountX * 100).toFixed(0)}%</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="range"
                                                                min="0.1"
                                                                max="3.0"
                                                                step="0.01"
                                                                value={zoomToolAmountX}
                                                                onChange={e => {
                                                                    const val = Number(e.target.value);
                                                                    setZoomToolAmountX(val);
                                                                    if (isAspectLocked) {
                                                                        setZoomToolAmountY(val);
                                                                        setZoomToolAmount(val);
                                                                    }
                                                                }}
                                                                className="flex-1 accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                            />
                                                            <button
                                                                onClick={() => setIsAspectLocked(!isAspectLocked)}
                                                                className={`p-1 rounded border transition-colors ${
                                                                    isAspectLocked
                                                                        ? 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                                                                        : 'bg-white/5 text-slate-500 border-white/10 hover:text-slate-300'
                                                                }`}
                                                                title="Lock Aspect Ratio"
                                                            >
                                                                <SlidersHorizontal className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                            <span>SCALE (HEIGHT)</span>
                                                            <span className="font-mono text-teal-400">{(zoomToolAmountY * 100).toFixed(0)}%</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0.1"
                                                            max="3.0"
                                                            step="0.01"
                                                            value={zoomToolAmountY}
                                                            onChange={e => {
                                                                const val = Number(e.target.value);
                                                                setZoomToolAmountY(val);
                                                                if (isAspectLocked) {
                                                                    setZoomToolAmountX(val);
                                                                    setZoomToolAmount(val);
                                                                }
                                                            }}
                                                            className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                        />
                                                    </div>

                                                    {/* Position X / Y */}
                                                    <div className="grid grid-cols-2 gap-3.5">
                                                        <div className="space-y-1">
                                                            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">POSITION X</span>
                                                            <div className="flex items-center bg-black/40 border border-white/10 rounded px-2 py-1">
                                                                <input
                                                                    type="number"
                                                                    value={posX}
                                                                    onChange={e => setPosX(Number(e.target.value))}
                                                                    className="w-full bg-transparent focus:outline-none text-white text-[11px] font-mono"
                                                                />
                                                                <span className="text-[9px] text-slate-600 font-bold ml-1">px</span>
                                                            </div>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">POSITION Y</span>
                                                            <div className="flex items-center bg-black/40 border border-white/10 rounded px-2 py-1">
                                                                <input
                                                                    type="number"
                                                                    value={posY}
                                                                    onChange={e => setPosY(Number(e.target.value))}
                                                                    className="w-full bg-transparent focus:outline-none text-white text-[11px] font-mono"
                                                                />
                                                                <span className="text-[9px] text-slate-600 font-bold ml-1">px</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Rotation degrees */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                            <span>ROTATE</span>
                                                            <span className="font-mono text-teal-400">{rotationDegrees}°</span>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <input
                                                                type="range"
                                                                min="-180"
                                                                max="180"
                                                                value={rotationDegrees}
                                                                onChange={e => setRotationDegrees(Number(e.target.value))}
                                                                className="flex-1 accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                            />
                                                            <button
                                                                onClick={() => setRotationDegrees(0)}
                                                                className="text-[9px] font-bold text-slate-500 hover:text-white uppercase transition-colors"
                                                            >
                                                                Reset
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Flip Horizontal / Vertical */}
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">FLIP</span>
                                                        <div className="flex gap-2">
                                                            <button
                                                                onClick={() => setFlipH(!flipH)}
                                                                className={`px-3 py-1.5 rounded-lg border text-[9px] font-bold transition-all ${
                                                                    flipH
                                                                        ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                                                                        : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                                                }`}
                                                            >
                                                                Horizontal
                                                            </button>
                                                            <button
                                                                onClick={() => setFlipV(!flipV)}
                                                                className={`px-3 py-1.5 rounded-lg border text-[9px] font-bold transition-all ${
                                                                    flipV
                                                                        ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                                                                        : 'bg-white/5 text-slate-400 border-white/5 hover:bg-white/10'
                                                                }`}
                                                            >
                                                                Vertical
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Corner Radius */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                            <span>CORNER RADIUS</span>
                                                            <span className="font-mono text-teal-400">{cornerRadius}px</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0"
                                                            max="100"
                                                            value={cornerRadius}
                                                            onChange={e => setCornerRadius(Number(e.target.value))}
                                                            className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                        />
                                                    </div>

                                                </div>
                                            )}
                                        </div>

                                        {/* COMPOSITING SECTION */}
                                        <div className="border border-white/[0.05] rounded-xl bg-black/25 overflow-hidden">
                                            <div className="flex items-center justify-between px-3 py-2.5 bg-white/[0.02] border-b border-white/[0.05]">
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isCompositingEnabled}
                                                        onChange={e => setIsCompositingEnabled(e.target.checked)}
                                                        className="rounded border-white/20 accent-teal-500 bg-black/40 w-3 h-3 cursor-pointer"
                                                    />
                                                    <span className="font-bold text-[10px] uppercase tracking-wider text-slate-200">Compositing</span>
                                                </div>
                                                <button
                                                    onClick={() => setIsCompositingExpanded(!isCompositingExpanded)}
                                                    className="text-slate-500 hover:text-slate-200"
                                                >
                                                    {isCompositingExpanded ? <ChevronLeft className="w-3.5 h-3.5 rotate-90" /> : <ChevronLeft className="w-3.5 h-3.5 -rotate-90" />}
                                                </button>
                                            </div>

                                            {isCompositingExpanded && (
                                                <div className={`p-3 space-y-4 ${!isCompositingEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
                                                    
                                                    {/* Opacity slider */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                            <span>OPACITY</span>
                                                            <span className="font-mono text-teal-400">{(previewOpacity * 100).toFixed(0)}%</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0"
                                                            max="1"
                                                            step="0.01"
                                                            value={previewOpacity}
                                                            onChange={e => setPreviewOpacity(Number(e.target.value))}
                                                            className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                        />
                                                    </div>

                                                    {/* Compositing features switches */}
                                                    <div className="space-y-2 text-[10px] font-bold text-slate-400">
                                                        {[
                                                            { label: 'Background Color', val: compositingBg, set: setCompositingBg },
                                                            { label: 'Drop Shadow', val: compositingShadow, set: setCompositingShadow },
                                                            { label: 'AI Eye Contact Fix', val: compositingEyeContact, set: setCompositingEyeContact },
                                                            { label: 'AI Smart Refocus', val: compositingRefocus, set: setCompositingRefocus },
                                                            { label: 'Dynamic Relighting', val: compositingRelight, set: setCompositingRelight },
                                                        ].map(feat => (
                                                            <div key={feat.label} className="flex items-center justify-between py-1 border-b border-white/[0.03] last:border-0">
                                                                <span>{feat.label}</span>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={feat.val}
                                                                    onChange={e => feat.set(e.target.checked)}
                                                                    className="rounded border-white/20 accent-teal-500 bg-black/40 w-3 h-3 cursor-pointer"
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>

                                                </div>
                                            )}
                                        </div>

                                    </div>
                                )}

                                {/* ── VIDEO -> MASK & AI MATTE PLACEHOLDERS ── */}
                                {inspectorTab === 'video' && inspectorSubTab !== 'basic' && (
                                    <div className="flex flex-col h-full items-center justify-center py-2 text-center gap-2">
                                        {inspectorSubTab === 'ai-matte' ? (
                                            <div className="w-full h-[320px] bg-black/20 rounded-xl overflow-hidden p-2">
                                                <CommandAgentPanel onExecuteActions={handleCommandActions} />
                                            </div>
                                        ) : (
                                            <>
                                                <Wand2 className="w-8 h-8 text-teal-400 animate-pulse mt-8" />
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-200">{inspectorSubTab} Controls</span>
                                                <span className="text-[9px] text-slate-500 max-w-[200px]">Advanced AI tools are ready to analyze and map targets. Click generate to apply.</span>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* ── AUDIO TAB ── */}
                                {inspectorTab === 'audio' && (
                                    <div className="space-y-4">
                                        <div className="border border-white/[0.05] rounded-xl bg-black/25 p-3.5 space-y-3.5">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-200">Volume Settings</div>
                                            
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                    <span>GAIN LEVEL</span>
                                                    <span className="font-mono text-teal-400">{(volumeLevel * 100).toFixed(0)}%</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="0"
                                                    max="2"
                                                    step="0.05"
                                                    value={volumeLevel}
                                                    onChange={e => setVolumeLevel(Number(e.target.value))}
                                                    className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                />
                                            </div>

                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold text-slate-400">MUTE AUDIO CHANNEL</span>
                                                <input
                                                    type="checkbox"
                                                    checked={isMuted}
                                                    onChange={e => setIsMuted(e.target.checked)}
                                                    className="rounded border-white/20 accent-teal-500 bg-black/40 w-3.5 h-3.5 cursor-pointer"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ── SPEED TAB ── */}
                                {inspectorTab === 'speed' && (
                                    <div className="space-y-4">
                                        <div className="border border-white/[0.05] rounded-xl bg-black/25 p-3.5 space-y-3.5">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-200">Speed Control</div>
                                            
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                    <span>MULTIPLIER</span>
                                                    <span className="font-mono text-teal-400">{speedValue.toFixed(2)}x</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="0.25"
                                                    max="4.00"
                                                    step="0.05"
                                                    value={speedValue}
                                                    onChange={e => setSpeedValue(Number(e.target.value))}
                                                    className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ── ANIMATION TAB ── */}
                                {inspectorTab === 'animation' && (
                                    <div className="space-y-4">
                                        <div className="border border-white/[0.05] rounded-xl bg-black/25 p-3.5 space-y-3.5">
                                            <div className="text-[11px] font-black uppercase tracking-wider text-slate-200">KEYFRAME EFFECTS</div>
                                            
                                            <div className="space-y-2">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">MOTION PATTERN</span>
                                                <div className="grid grid-cols-2 gap-3">
                                                    {(['none', 'zoom-in', 'zoom-out', 'pulse'] as const).map(mode => (
                                                        <button
                                                            key={mode}
                                                            onClick={() => setKeyframeMode(mode)}
                                                            className={`py-4 text-[10px] font-black uppercase border rounded-xl transition-all ${
                                                                keyframeMode === mode
                                                                    ? 'bg-[#0a2324] text-teal-300 border-teal-500 shadow-[0_0_12px_rgba(20,184,166,0.3)]'
                                                                    : 'bg-[#13141f] text-slate-400 border-white/5 hover:border-white/10 hover:text-slate-200'
                                                            }`}
                                                        >
                                                            {mode}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {keyframeMode !== 'none' && (
                                                <div className="space-y-1.5 pt-1">
                                                    <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                                        <span>EFFECT STRENGTH</span>
                                                        <span className="font-mono text-teal-400">{(keyframeAmount * 100).toFixed(0)}%</span>
                                                    </div>
                                                    <input
                                                        type="range"
                                                        min="1.0"
                                                        max="2.0"
                                                        step="0.05"
                                                        value={keyframeAmount}
                                                        onChange={e => setKeyframeAmount(Number(e.target.value))}
                                                        className="w-full accent-teal-500 h-1 bg-white/10 rounded-full cursor-pointer"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                            </div>

                            {/* Hidden file input */}
                            <input
                                type="file"
                                ref={mediaInputRef}
                                multiple
                                accept="video/*,image/*"
                                onChange={handleMediaImport}
                                className="hidden"
                            />
                        </div>
                    </motion.aside>

                </div>

                {/* Bottom Panel: Multitrack Timeline lanes and Audio Mixer */}
                <div className={`${timelineSize === 'minimized' ? 'h-[120px]' :
                    timelineSize === 'maximized' ? 'h-[460px]' : 'h-[280px]'
                    } flex-none border-t border-white/10 bg-black/25 backdrop-blur-3xl flex p-4 gap-4 overflow-hidden select-none transition-all duration-300`}>
                    {/* Timeline hub container */}
                    <div className="flex-1 overflow-hidden h-full">
                        <TimelineHub
                            session={session}
                            mediaItems={mediaItems}
                            currentTime={globalCurrentTime}
                            getClipGlobalStart={getClipGlobalStart}
                            audioTracks={audioTracks}
                            captions={captions}
                            currentCaption={currentCaption}
                            setCurrentCaption={setCurrentCaption}
                            progress={progress}
                            handleTimelineClick={handleTimelineClick}
                            activePreviewId={activePreviewId}
                            setActivePreviewId={setActivePreviewId}
                            isPlaying={isPlaying}
                            clipTrimRanges={clipTrimRanges}
                            setClipTrimRanges={setClipTrimRanges}
                            getTrimRangeForItem={getTrimRangeForItem}
                            videoRef={videoRef}
                            handleAddAudio={handleAddAudio}
                            handleAddVideo={() => mediaInputRef.current?.click()}
                            handleReorderClips={handleReorderClips}
                            handleDeleteClip={handleDeleteClip}
                            getMediaDuration={getMediaDuration}
                            setMediaItems={setMediaItems}
                            saveToUndo={saveToUndo}
                            timelineSize={timelineSize}
                            setTimelineSize={setTimelineSize}
                            overlayTextStylePreset={overlayTextStylePreset}
                            overlayTextStylePresetCss={getOverlayTextStylePresetCss(overlayTextStylePreset)}
                            extractingAudio={extractingAudio}
                            setExtractingAudio={setExtractingAudio}
                            audioError={audioError}
                            setAudioError={setAudioError}
                            showReadLine={showReadLine}
                            setShowReadLine={setShowReadLine}
                            selectPreviewWithTransition={selectPreviewWithTransition}
                            handleAddAssetToTimeline={handleAddAssetToTimeline}
                        />
                    </div>


                </div>
            </main>



            <PremiumModal
                open={isPremiumModalOpen}
                onOpenChange={setIsPremiumModalOpen}
                feature={premiumFeature}
            />

            <CustomRatioModal
                open={isCustomFrameOpen}
                onOpenChange={setIsCustomFrameOpen}
                currentWidth={aspectRatio.width}
                currentHeight={aspectRatio.height}
                onApply={applyAspectRatio}
            />
            {/* Music Picker Modal */}
            <MusicPickerModal
                isOpen={isMusicPickerOpen}
                onClose={() => setIsMusicPickerOpen(false)}
                videoDuration={Math.max(...mediaItems.map(m => m.duration), 10)}
            />




            {/* Custom Styles overrides */}
            <style dangerouslySetInnerHTML={{
                __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(168, 85, 247, 0.2);
        }
      `}} />

        </div>
    );
});
