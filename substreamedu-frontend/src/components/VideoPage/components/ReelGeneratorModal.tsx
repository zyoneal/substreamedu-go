import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useIntl } from 'react-intl';
import X from 'lucide-react/dist/esm/icons/x';
import Play from 'lucide-react/dist/esm/icons/play';
import Pause from 'lucide-react/dist/esm/icons/pause';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-cw';
import Download from 'lucide-react/dist/esm/icons/download';
import Smartphone from 'lucide-react/dist/esm/icons/smartphone';
import Film from 'lucide-react/dist/esm/icons/film';
import Eye from 'lucide-react/dist/esm/icons/eye';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import styles from './ReelGeneratorModal.module.css';
import { useClipSource } from '../hooks/useClipSource';
import { debugLog, debugError } from '../../../utils/debug';
import { useDialog } from '../../../hooks/useDialog';

export interface ReelGeneratorModalProps {
    isOpen: boolean;
    onClose: () => void;
    word: string;
    translation: string;
    transcription?: string;
    sentence: string;
    startSec: number;
    endSec: number;
    videoSource: string | null;
    youtubeVideoId?: string | null;
    movieTitle?: string;
    contextSubtitles?: { start: number; end: number; text: string }[];
}

// Helper: Rounded Rectangle
const drawRoundedRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
};

// Helper: Pill Text with dark translucent backdrop box
const drawTextWithBox = (
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    centerY: number,
    font: string,
    textColor: string,
    bgColor: string = 'rgba(0, 0, 0, 0.48)',
    padX: number = 18,
    padY: number = 8,
    radius: number = 10,
    borderColor?: string
) => {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textMetrics = ctx.measureText(text);
    const textW = textMetrics.width;
    const textAscent = textMetrics.actualBoundingBoxAscent || 14;
    const textDescent = textMetrics.actualBoundingBoxDescent || 5;
    const boxH = textAscent + textDescent + padY * 2;
    const boxW = textW + padX * 2;
    const boxX = centerX - boxW / 2;
    const boxY = centerY - boxH / 2;

    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fillStyle = bgColor;
    ctx.fill();

    if (borderColor) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = borderColor;
        ctx.stroke();
    }

    ctx.fillStyle = textColor;
    ctx.fillText(text, centerX, centerY);
    ctx.restore();
};

export const ReelGeneratorModal: React.FC<ReelGeneratorModalProps> = ({
    isOpen,
    onClose,
    word,
    translation,
    transcription,
    sentence,
    startSec,
    endSec,
    videoSource,
    youtubeVideoId,
    movieTitle = 'Movie Clip',
    contextSubtitles,
}) => {
    const intl = useIntl();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const hiddenVideoRef = useRef<HTMLVideoElement>(null);
    const animFrameIdRef = useRef<number | null>(null);

    // Auto calculate at least 10 seconds of video duration around the target subtitle
    const subDuration = Math.max(0.5, endSec - startSec);
    const MIN_DURATION = 10.0;
    const neededExtra = Math.max(0, MIN_DURATION - subDuration);
    
    // Balanced padding: 35% before dialogue (lead-in context) and 65% after (reaction/scene continuation)
    const leadIn = Math.max(2.0, neededExtra * 0.35);
    const effectiveStart = Math.max(0, startSec - leadIn);
    const effectiveEnd = Math.max(effectiveStart + MIN_DURATION, endSec + Math.max(2.5, neededExtra * 0.65));
    const totalDurationSec = (effectiveEnd - effectiveStart).toFixed(1);

    const [isPlaying, setIsPlaying] = useState<boolean>(true);
    const [isExporting, setIsExporting] = useState<boolean>(false);
    const dialog = useDialog(isOpen, onClose, !isExporting);
    const [exportProgress, setExportProgress] = useState<number>(0);
    const [theme, setTheme] = useState<'classic-cyan' | 'cinematic-gold' | 'minimal-dark'>('classic-cyan');
    const [framingMode, setFramingMode] = useState<'cinema-focus' | 'wide-fit'>('cinema-focus');
    const [showTikTokGuides, setShowTikTokGuides] = useState<boolean>(false);

    // YouTube clip handling and high-res poster preloading
    const activeYoutubeId = youtubeVideoId || (() => {
        if (!videoSource) return null;
        const match = videoSource.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
        return match ? match[1] : null;
    })();

    const posterImgRef = useRef<HTMLImageElement | null>(null);
    const [posterLoaded, setPosterLoaded] = useState<boolean>(false);
    const [videoLoaded, setVideoLoaded] = useState<boolean>(false);

    useEffect(() => {
        if (!isOpen) return;
        setVideoLoaded(false);
        if (!activeYoutubeId) {
            posterImgRef.current = null;
            setPosterLoaded(false);
            return;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            posterImgRef.current = img;
            setPosterLoaded(true);
        };
        img.onerror = () => {
            const fallbackImg = new Image();
            fallbackImg.crossOrigin = 'anonymous';
            fallbackImg.onload = () => {
                posterImgRef.current = fallbackImg;
                setPosterLoaded(true);
            };
            fallbackImg.src = `https://img.youtube.com/vi/${activeYoutubeId}/hqdefault.jpg`;
        };
        img.src = `https://img.youtube.com/vi/${activeYoutubeId}/maxresdefault.jpg`;
    }, [isOpen, activeYoutubeId]);

    // Construct backend clip endpoint for YouTube videos or use local videoSource
    const { source: clipSource, failed: clipFailed } = useClipSource(isOpen && activeYoutubeId
        ? `/api/youtube/clip/${activeYoutubeId}?start=${Math.floor(effectiveStart)}&end=${Math.ceil(effectiveEnd)}`
        : null);
    const effectiveVideoSource = activeYoutubeId
        ? clipSource
        : (videoSource && !videoSource.includes('youtube.com') && !videoSource.includes('youtu.be') ? videoSource : null);

    const clipStart = activeYoutubeId ? 0 : effectiveStart;
    const clipEnd = activeYoutubeId ? (effectiveEnd - effectiveStart) : effectiveEnd;

    // Clean word formatting
    const cleanWord = word.replace(/^[^\w\u0400-\u04FF]+|[^\w\u0400-\u04FF]+$/g, '');

    // Main Canvas Render Frame (High-End Cinematic 9:16 Layout matching Python generator)
    const renderCanvasFrame = useCallback((includeGuides: boolean = false) => {
        const canvas = canvasRef.current;
        const video = hiddenVideoRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const W = canvas.width;  // 720
        const H = canvas.height; // 1280

        // Theme palette configurations
        const themeConfig = {
            'classic-cyan': {
                badgeColor: '#38bdf8',
                badgeBg: 'rgba(0, 0, 0, 0.48)',
                badgeBorder: 'rgba(56, 189, 248, 0.35)',
                wordColor: '#ffffff',
                transColor: '#facc15',
                transBg: 'rgba(0, 0, 0, 0.48)',
                transBorder: 'rgba(250, 204, 21, 0.28)',
                highlightColor: '#facc15',
                highlightBg: 'rgba(250, 204, 21, 0.24)',
            },
            'cinematic-gold': {
                badgeColor: '#fbbf24',
                badgeBg: 'rgba(0, 0, 0, 0.48)',
                badgeBorder: 'rgba(251, 191, 36, 0.35)',
                wordColor: '#ffffff',
                transColor: '#f59e0b',
                transBg: 'rgba(0, 0, 0, 0.48)',
                transBorder: 'rgba(245, 158, 11, 0.28)',
                highlightColor: '#fbbf24',
                highlightBg: 'rgba(251, 191, 36, 0.24)',
            },
            'minimal-dark': {
                badgeColor: '#e2e8f0',
                badgeBg: 'rgba(0, 0, 0, 0.55)',
                badgeBorder: 'rgba(255, 255, 255, 0.20)',
                wordColor: '#ffffff',
                transColor: '#38bdf8',
                transBg: 'rgba(0, 0, 0, 0.55)',
                transBorder: 'rgba(56, 189, 248, 0.28)',
                highlightColor: '#38bdf8',
                highlightBg: 'rgba(56, 189, 248, 0.20)',
            },
        }[theme] || {
            badgeColor: '#38bdf8',
            badgeBg: 'rgba(0, 0, 0, 0.48)',
            badgeBorder: 'rgba(56, 189, 248, 0.35)',
            wordColor: '#ffffff',
            transColor: '#facc15',
            transBg: 'rgba(0, 0, 0, 0.48)',
            transBorder: 'rgba(250, 204, 21, 0.28)',
            highlightColor: '#facc15',
            highlightBg: 'rgba(250, 204, 21, 0.24)',
        };

        const isCinemaFocus = framingMode === 'cinema-focus';

        // 1. Background: Deep Cinematic Canvas Base
        ctx.fillStyle = '#0a0b0f';
        ctx.fillRect(0, 0, W, H);

        // 2. 100% Canvas Bleed Ambient Blurred Video Backdrop
        // High brightness & saturation keeps background dynamic and prevents pitch-black static detection
        if (video && video.readyState >= 2) {
            ctx.save();
            ctx.filter = 'blur(26px) brightness(0.72) saturate(1.4)';
            ctx.drawImage(video, -20, -20, W + 40, H + 40);
            ctx.restore();
        } else if (posterImgRef.current && posterLoaded) {
            ctx.save();
            ctx.filter = 'blur(26px) brightness(0.72) saturate(1.4)';
            ctx.drawImage(posterImgRef.current, -20, -20, W + 40, H + 40);
            ctx.restore();
        }

        // Soft gradient overlay to preserve background movement while ensuring crisp text contrast
        ctx.fillStyle = 'rgba(10, 11, 15, 0.20)';
        ctx.fillRect(0, 0, W, H);

        // 3. Cinema Video Geometry
        // Canvas is 720x1280.
        // In 'cinema-focus': height = 675px (occupies 52.7% of vertical height, zooming in on actors/faces, eliminating the letterboxed 16:9 look)
        // In 'wide-fit': height = 405px (classic 16:9 widescreen)
        const videoX = 0;
        const videoW = W; // 720px edge-to-edge
        const videoH = isCinemaFocus ? 675 : Math.round((W * 9) / 16); // 675px vs 405px
        const videoY = isCinemaFocus ? 265 : Math.round((H - videoH) / 2); // 265px vs 438px

        ctx.save();
        if (video && video.readyState >= 2) {
            const sw = video.videoWidth || 1280;
            const sh = video.videoHeight || 720;
            if (isCinemaFocus) {
                // Focus crop: Center crop to 720:675 aspect ratio (zooms in on characters/faces)
                const targetAspect = videoW / videoH;
                const cropH = sh;
                const cropW = Math.min(sw, Math.round(sh * targetAspect));
                const sx = Math.max(0, Math.round((sw - cropW) / 2));
                const sy = 0;
                ctx.drawImage(video, sx, sy, cropW, cropH, videoX, videoY, videoW, videoH);
            } else {
                // 16:9 classic with subtle 1.06x anti-hash zoom
                const zoom = 1.06;
                const cropW = sw / zoom;
                const cropH = sh / zoom;
                const sx = (sw - cropW) / 2;
                const sy = (sh - cropH) / 2;
                ctx.drawImage(video, sx, sy, cropW, cropH, videoX, videoY, videoW, videoH);
            }
        } else if (posterImgRef.current && posterLoaded) {
            ctx.drawImage(posterImgRef.current, videoX, videoY, videoW, videoH);
            if (!videoLoaded && activeYoutubeId) {
                drawTextWithBox(
                    ctx,
                    clipFailed ? intl.formatMessage({ id: 'reel.unavailable', defaultMessage: 'Clip unavailable' }) : intl.formatMessage({ id: 'reel.preparing', defaultMessage: 'Preparing HD Clip...' }),
                    W / 2,
                    videoY + videoH / 2,
                    '600 13px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif',
                    '#ffffff',
                    'rgba(13, 14, 18, 0.75)',
                    18,
                    8,
                    14,
                    'rgba(255, 255, 255, 0.2)'
                );
            }
        } else {
            ctx.fillStyle = '#14151c';
            ctx.fillRect(videoX, videoY, videoW, videoH);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.font = '500 16px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Cinema Scene', W / 2, videoY + videoH / 2);
        }
        ctx.restore();

        // Subtle 1px dividing line at video top boundary
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, videoY);
        ctx.lineTo(W, videoY);
        ctx.stroke();
        ctx.restore();

        // Dynamic 60fps Playback Progress Bar along bottom edge of video
        // Eliminates TikTok's "static image / slideshow" detection by generating continuous optical flow motion vectors across all frames
        const currentT = video ? video.currentTime : 0;
        const clipDuration = Math.max(0.1, clipEnd - clipStart);
        const progress = Math.max(0, Math.min(1, (currentT - clipStart) / clipDuration));
        const barHeight = 4;
        const barY = videoY + videoH - barHeight;

        // Base background track
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fillRect(0, barY, W, barHeight);

        // Active glowing progress fill
        if (progress > 0) {
            ctx.save();
            ctx.shadowColor = themeConfig.highlightColor;
            ctx.shadowBlur = 8;
            ctx.fillStyle = themeConfig.highlightColor;
            ctx.fillRect(0, barY, W * progress, barHeight);

            // Sleek glowing head pip indicator
            ctx.beginPath();
            ctx.arc(W * progress, barY + barHeight / 2, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 6;
            ctx.fill();
            ctx.restore();
        }

        // 4. Top Vocabulary Stack (Positioned in Safe Zone above video - Pure Typography, No Enclosing Boxes)
        const rawTrans = (translation || '').replace(/^\(+|\)+$/g, '').trim();
        const displayTrans = rawTrans ? `(${rawTrans})` : '';

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Deep drop shadow ensures razor-sharp legibility directly on blurred video backdrop
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;

        if (isCinemaFocus) {
            // Compact, stylish header positioned in Y: 150 to 255
            ctx.font = '700 13.5px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillStyle = themeConfig.badgeColor;
            (ctx as any).letterSpacing = '2.5px';
            ctx.fillText('LEARN ENGLISH', W / 2, 168);

            const wordText = cleanWord.length > 20 ? cleanWord.slice(0, 19) + '…' : cleanWord;
            ctx.font = '800 44px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillStyle = themeConfig.wordColor;
            (ctx as any).letterSpacing = '-0.5px';
            ctx.fillText(wordText, W / 2, 210);

            if (displayTrans) {
                const transText = displayTrans.length > 30 ? displayTrans.slice(0, 29) + '…)' : displayTrans;
                ctx.font = '700 26px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
                ctx.fillStyle = themeConfig.transColor;
                (ctx as any).letterSpacing = '0px';
                ctx.fillText(transText, W / 2, 248);
            }
        } else {
            // Wide-fit header centered in Y: 180 to 420
            ctx.font = '700 15px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillStyle = themeConfig.badgeColor;
            (ctx as any).letterSpacing = '2.5px';
            ctx.fillText('LEARN ENGLISH', W / 2, transcription ? 215 : 228);

            const wordText = cleanWord.length > 20 ? cleanWord.slice(0, 19) + '…' : cleanWord;
            ctx.font = '800 52px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillStyle = themeConfig.wordColor;
            (ctx as any).letterSpacing = '-0.5px';
            ctx.fillText(wordText, W / 2, transcription ? 272 : 285);

            if (transcription) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
                ctx.font = '500 18px "Inter IPA", monospace';
                (ctx as any).letterSpacing = '0px';
                ctx.fillText(transcription, W / 2, 318);
            }

            if (displayTrans) {
                const transText = displayTrans.length > 30 ? displayTrans.slice(0, 29) + '…)' : displayTrans;
                ctx.font = '700 32px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
                ctx.fillStyle = themeConfig.transColor;
                (ctx as any).letterSpacing = '0px';
                ctx.fillText(transText, W / 2, transcription ? 368 : 348);
            }
        }
        ctx.restore();

        // 5. Bottom Subtitle & Context (Positioned below video - Pure Text, No Card Box)
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Deep drop shadow for crisp dialogue readability
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;

        const maxTextW = 560; // Leaves comfortable margins for mobile social buttons
        const lineSpacing = isCinemaFocus ? 33 : 36;
        const normalFont = isCinemaFocus
            ? '500 22px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif'
            : '500 23px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
        const matchFont = isCinemaFocus
            ? '700 23px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif'
            : '700 24px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';

        // 1. Calculate target fixed position for subtitles and watermark to avoid jumping
        let targetLinesCount = 1;
        let tLen = 0;
        ctx.font = normalFont;
        sentence.split(/\s+/).filter(Boolean).forEach(w => {
            const wordW = ctx.measureText(w + ' ').width;
            if (tLen + wordW > maxTextW && tLen > 0) {
                targetLinesCount++;
                tLen = wordW;
            } else {
                tLen += wordW;
            }
        });
        const targetTotalLinesH = targetLinesCount * lineSpacing;
        const targetStartY = isCinemaFocus
            ? Math.max(965, 1020 - targetTotalLinesH / 2)
            : Math.max(890, 950 - targetTotalLinesH / 2);
        const fixedWatermarkY = targetStartY + targetLinesCount * lineSpacing + 45;

        // 2. Determine active dynamic sentence based on video time
        let activeSentence = sentence;
        if (video) {
            const absoluteTime = activeYoutubeId ? Math.floor(effectiveStart) + video.currentTime : video.currentTime;
            if (contextSubtitles && contextSubtitles.length > 0) {
                const activeSub = contextSubtitles.find(s => absoluteTime >= s.start && absoluteTime <= s.end);
                activeSentence = activeSub ? activeSub.text : '';
            } else {
                // If no context subtitles, just show the selected sentence dynamically during its bounds
                const isVisible = absoluteTime >= startSec && absoluteTime <= endSec;
                activeSentence = isVisible ? sentence : '';
            }
        }

        interface RenderWord {
            text: string;
            isMatch: boolean;
            width: number;
        }

        const lines: RenderWord[][] = [];
        if (activeSentence) {
            const words = activeSentence.split(/\s+/).filter(Boolean);
            let currentLine: RenderWord[] = [];
            let currentLineWidth = 0;

            words.forEach((w) => {
                const stripped = w.replace(/^[^\w\u0400-\u04FF]+|[^\w\u0400-\u04FF]+$/g, '');
                const isMatch = stripped.toLowerCase() === cleanWord.toLowerCase();
                ctx.font = isMatch ? matchFont : normalFont;
                const wordW = ctx.measureText(w + ' ').width;

                if (currentLineWidth + wordW > maxTextW && currentLine.length > 0) {
                    lines.push(currentLine);
                    currentLine = [];
                    currentLineWidth = 0;
                }

                currentLine.push({ text: w, isMatch, width: wordW });
                currentLineWidth += wordW;
            });

            if (currentLine.length > 0) {
                lines.push(currentLine);
            }
        }

        // Draw active dynamic sentence
        const activeTotalLinesH = lines.length * lineSpacing;
        // Center the active lines relative to the target container to prevent vertical jumping
        const activeStartY = targetStartY + (targetTotalLinesH - activeTotalLinesH) / 2;

        lines.forEach((lineWords, lineIdx) => {
            const lineWidth = lineWords.reduce((sum, item) => sum + item.width, 0);
            let curX = (W - lineWidth) / 2; // Center each subtitle line horizontally
            const lineY = activeStartY + lineIdx * lineSpacing;

            lineWords.forEach((item) => {
                ctx.font = item.isMatch ? matchFont : normalFont;
                ctx.fillStyle = item.isMatch ? themeConfig.highlightColor : '#ffffff';
                ctx.textAlign = 'left';
                ctx.fillText(item.text + ' ', curX, lineY);
                curX += item.width;
            });
        });
        ctx.restore();

        // 5.5 Branding / Watermark (SubStreamEdu)
        ctx.save();
        
        const brandText = "SubStreamEdu";
        const sloganText = "Highlight, save, and review";
        
        const brandFont = '700 13px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
        const sloganFont = '500 13px "e-Ukraine", -apple-system, BlinkMacSystemFont, sans-serif';
        
        // Measure sizes
        ctx.font = brandFont;
        const brandW = ctx.measureText(brandText).width;
        
        ctx.font = sloganFont;
        const sloganW = ctx.measureText(sloganText).width;
        
        const gap = 12; // Gap between elements
        const dividerW = 1;
        
        const contentW = brandW + gap * 2 + dividerW + sloganW;
        const padX = 16;
        const boxH = 32; 
        const boxW = contentW + padX * 2;
        
        const boxX = (W - boxW) / 2;
        const boxY = fixedWatermarkY - boxH / 2;
        
        // Draw Pill Background
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.stroke();
        
        // Setup Text Rendering
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        let curX = boxX + padX;
        
        // Draw Brand
        ctx.font = brandFont;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'; // Bright white
        ctx.fillText(brandText, curX, fixedWatermarkY);
        
        curX += brandW + gap;
        
        // Draw Subtle Divider
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(curX, boxY + 10, dividerW, boxH - 20);
        
        curX += dividerW + gap;
        
        // Draw Slogan
        ctx.font = sloganFont;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'; // Softer opacity
        ctx.fillText(sloganText, curX, fixedWatermarkY);
        
        ctx.restore();

        // 6. Optional Safe Zone Overlay Guides (Disabled by default, toggleable via Eye icon)
        if (includeGuides) {
            ctx.save();
            ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
            ctx.fillRect(0, 0, W, 140);
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(0, 0, W, 140);

            ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
            ctx.font = '600 11px "e-Ukraine", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('TikTok Header / Search Zone (Y < 140px)', W / 2, 80);

            ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
            ctx.fillRect(0, 1120, W, H - 1120);
            ctx.strokeRect(0, 1120, W, H - 1120);

            ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
            ctx.fillText('TikTok Author & Nav Bar Zone (Y > 1120px)', W / 2, 1180);

            ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
            ctx.fillRect(W - 110, 480, 110, 470);
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
            ctx.strokeRect(W - 110, 480, 110, 470);

            ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
            ctx.font = '600 10px "e-Ukraine", sans-serif';
            ctx.fillText('TikTok Icons', W - 55, 710);
            ctx.restore();
        }
    }, [
        cleanWord, transcription, translation, sentence, theme, framingMode,
        posterLoaded, videoLoaded, clipFailed, activeYoutubeId, clipStart, clipEnd,
        contextSubtitles, effectiveStart, endSec, startSec, intl
    ]);

    // Hidden Video Sync & Looping Loop
    useEffect(() => {
        if (!isOpen) return;

        const video = hiddenVideoRef.current;
        if (!video) return;

        video.currentTime = clipStart;

        const onTimeUpdate = () => {
            if (video.currentTime >= clipEnd) {
                video.currentTime = clipStart;
            }
        };

        const onLoadedMetadata = () => {
            video.currentTime = clipStart;
            if (isPlaying) {
                video.play().catch(() => {});
            }
        };

        const onCanPlay = () => {
            setVideoLoaded(true);
        };

        video.addEventListener('timeupdate', onTimeUpdate);
        video.addEventListener('loadedmetadata', onLoadedMetadata);
        video.addEventListener('canplay', onCanPlay);
        video.addEventListener('loadeddata', onCanPlay);

        if (isPlaying) {
            video.play().catch(() => {});
        }

        const renderLoop = () => {
            renderCanvasFrame(showTikTokGuides);
            animFrameIdRef.current = requestAnimationFrame(renderLoop);
        };

        renderLoop();

        return () => {
            video.removeEventListener('timeupdate', onTimeUpdate);
            video.removeEventListener('loadedmetadata', onLoadedMetadata);
            video.removeEventListener('canplay', onCanPlay);
            video.removeEventListener('loadeddata', onCanPlay);
            if (animFrameIdRef.current) {
                cancelAnimationFrame(animFrameIdRef.current);
            }
        };
    }, [isOpen, clipStart, clipEnd, isPlaying, showTikTokGuides, renderCanvasFrame]);

    // Play / Pause Toggle
    const handleTogglePlay = () => {
        const video = hiddenVideoRef.current;
        if (!video) return;

        if (isPlaying) {
            video.pause();
            setIsPlaying(false);
        } else {
            video.play().catch(() => {});
            setIsPlaying(true);
        }
    };

    const handleRestart = () => {
        const video = hiddenVideoRef.current;
        if (!video) return;
        video.currentTime = clipStart;
        video.play().catch(() => {});
        setIsPlaying(true);
    };

    // Client-Side Video Export (.mp4 / WebM)
    const handleExportReel = async () => {
        const canvas = canvasRef.current;
        const video = hiddenVideoRef.current;
        if (!canvas) return;

        setIsExporting(true);
        setExportProgress(0);

        try {
            // Stop preview loop
            if (animFrameIdRef.current) {
                cancelAnimationFrame(animFrameIdRef.current);
            }
            if (video) {
                video.pause();
            }

            // Set up MediaStream from Canvas (60fps) + Audio
            const canvasStream = canvas.captureStream(60);

            // Capture Audio if available
            if (video && video.readyState >= 2) {
                try {
                    // @ts-ignore
                    const audioStream = video.captureStream ? video.captureStream() : video.mozCaptureStream ? video.mozCaptureStream() : null;
                    if (audioStream && audioStream.getAudioTracks().length > 0) {
                        audioStream.getAudioTracks().forEach((track: MediaStreamTrack) => {
                            canvasStream.addTrack(track);
                        });
                    }
                } catch (e) {
                    debugLog('[ReelGenerator] Audio track capture not supported:', e);
                }
            }

            const mimeTypes = [
                'video/mp4;codecs=h264,aac',
                'video/mp4',
                'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp8,opus',
                'video/webm',
            ];

            let selectedMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
            const recorder = new MediaRecorder(canvasStream, {
                mimeType: selectedMime,
                videoBitsPerSecond: 8000000, // 8 Mbps high quality
            });

            const chunks: Blob[] = [];
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    chunks.push(e.data);
                }
            };

            const durationSec = effectiveEnd - effectiveStart;
            if (video && video.readyState >= 2) {
                video.currentTime = clipStart;
                await new Promise((r) => setTimeout(r, 200));
                video.play().catch(() => {});
            }

            recorder.start(100);

            const startTime = Date.now();
            const exportInterval = setInterval(() => {
                const elapsed = (Date.now() - startTime) / 1000;
                const progress = Math.min(100, Math.round((elapsed / durationSec) * 100));
                setExportProgress(progress);

                // Render clean frames WITHOUT guide overlays for the final video
                renderCanvasFrame(false);

                const isVideoFinished = video && video.readyState >= 2 && video.currentTime >= clipEnd;
                if (elapsed >= durationSec || isVideoFinished) {
                    clearInterval(exportInterval);
                    if (video) {
                        video.pause();
                    }
                    recorder.stop();
                }
            }, 1000 / 60);

            recorder.onstop = () => {
                const isMp4 = selectedMime.includes('mp4');
                const blob = new Blob(chunks, { type: selectedMime });
                const url = URL.createObjectURL(blob);

                const a = document.createElement('a');
                a.href = url;
                a.download = `reel_${cleanWord}.${isMp4 ? 'mp4' : 'webm'}`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);

                setIsExporting(false);
                setExportProgress(100);

                // Resume preview loop
                if (video && video.readyState >= 2) {
                    video.currentTime = clipStart;
                    video.play().catch(() => {});
                }
                setIsPlaying(true);
            };
        } catch (err) {
            debugError('[ReelGenerator] Export failed:', err);
            alert(intl.formatMessage({ id: 'reel.failed', defaultMessage: 'Failed to generate vertical video.' }));
            setIsExporting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div
            data-surface="espresso"
            className={styles.modalOverlay}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div ref={dialog} className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby="reel-dialog-title">
                {/* Hidden Source Video for Canvas Sampling */}
                {(activeYoutubeId || effectiveVideoSource) && (
                    <video
                        ref={hiddenVideoRef}
                        src={effectiveVideoSource ?? undefined}
                        crossOrigin="anonymous"
                        playsInline
                        muted={false}
                        style={{ display: 'none' }}
                        onCanPlay={() => setVideoLoaded(true)}
                        onLoadedData={() => setVideoLoaded(true)}
                    />
                )}

                {/* Header */}
                <div className={styles.modalHeader}>
                    <div className={styles.headerTitleGroup}>
                        <div className={styles.headerLogoBadge}>
                            <Smartphone size={20} />
                        </div>
                        <div>
                            <h2 id="reel-dialog-title" className={styles.headerTitle}>{intl.formatMessage({ id: 'reel.title', defaultMessage: 'Vertical Reel Generator' })}</h2>
                            <p className={styles.headerSubtitle}>{intl.formatMessage({ id: 'reel.subtitle', defaultMessage: '9:16 Cinematic Social Video (TikTok, Reels & Shorts)' })}</p>
                        </div>
                    </div>
                    <button className={styles.closeButton} onClick={onClose} aria-label={intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}>
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className={styles.modalBody}>
                    {/* Left: 9:16 Phone Mockup Canvas Preview */}
                    <div className={styles.previewSection}>
                        <div className={styles.phoneFrame}>
                            <div className={styles.phoneNotch} />
                            <canvas
                                ref={canvasRef}
                                width={720}
                                height={1280}
                                className={styles.previewCanvas}
                            />
                        </div>

                        <div className={styles.previewControlsBar}>
                            <button
                                className={styles.iconControlBtn}
                                onClick={handleTogglePlay}
                                data-tip={isPlaying ? intl.formatMessage({ id: 'reel.pause', defaultMessage: 'Pause' }) : intl.formatMessage({ id: 'reel.play', defaultMessage: 'Play' })}
                                aria-label={isPlaying ? intl.formatMessage({ id: 'reel.pause', defaultMessage: 'Pause' }) : intl.formatMessage({ id: 'reel.play', defaultMessage: 'Play' })}
                            >
                                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                            </button>
                            <button
                                className={styles.iconControlBtn}
                                onClick={handleRestart}
                                data-tip={intl.formatMessage({ id: 'reel.replay', defaultMessage: 'Replay from start' })}
                                aria-label={intl.formatMessage({ id: 'reel.replay', defaultMessage: 'Replay from start' })}
                            >
                                <RotateCcw size={15} />
                            </button>
                            <button
                                className={`${styles.iconControlBtn} ${showTikTokGuides ? styles.activeGuideBtn : ''}`}
                                onClick={() => setShowTikTokGuides(!showTikTokGuides)}
                                data-tip={showTikTokGuides ? intl.formatMessage({ id: 'reel.hideGuides', defaultMessage: 'Hide TikTok Safe Area Guides' }) : intl.formatMessage({ id: 'reel.showGuides', defaultMessage: 'Show TikTok Safe Area Guides' })}
                                aria-label={showTikTokGuides ? intl.formatMessage({ id: 'reel.hideGuides', defaultMessage: 'Hide TikTok Safe Area Guides' }) : intl.formatMessage({ id: 'reel.showGuides', defaultMessage: 'Show TikTok Safe Area Guides' })}
                            >
                                {showTikTokGuides ? <Eye size={15} /> : <EyeOff size={15} />}
                            </button>
                        </div>
                    </div>

                    {/* Right: Clean Settings & Info */}
                    <div className={styles.settingsSection}>
                        {/* Word Details */}
                        <div className={styles.configCard}>
                            <span className={styles.configCardTitle}>{intl.formatMessage({ id: 'reel.wordCard', defaultMessage: 'Selected Word Card' })}</span>
                            <div className={styles.wordPreviewHeader}>
                                <span className={styles.heroWordText}>{cleanWord}</span>
                                {transcription && (
                                    <span className={styles.heroTranscription}>{transcription}</span>
                                )}
                                <span className={styles.heroTranslationBadge}>{translation}</span>
                            </div>
                            <div className={styles.sentenceBox}>
                                "{sentence}"
                            </div>
                        </div>

                        {/* Theme Picker */}
                        <div className={styles.configCard}>
                            <span className={styles.configCardTitle}>{intl.formatMessage({ id: 'reel.palette', defaultMessage: 'Visual Palette' })}</span>
                            <div className={styles.themePicker}>
                                <button
                                    className={`${styles.themeOptionBtn} ${theme === 'classic-cyan' ? styles.activeTheme : ''}`}
                                    onClick={() => setTheme('classic-cyan')}
                                >
                                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', backgroundColor: '#38bdf8', marginRight: 6 }} /> {intl.formatMessage({ id: 'reel.cyan', defaultMessage: 'Classic Cyan' })}
                                </button>
                                <button
                                    className={`${styles.themeOptionBtn} ${theme === 'cinematic-gold' ? styles.activeTheme : ''}`}
                                    onClick={() => setTheme('cinematic-gold')}
                                >
                                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', backgroundColor: '#f59e0b', marginRight: 6 }} /> {intl.formatMessage({ id: 'reel.gold', defaultMessage: 'Cinematic Gold' })}
                                </button>
                                <button
                                    className={`${styles.themeOptionBtn} ${theme === 'minimal-dark' ? styles.activeTheme : ''}`}
                                    onClick={() => setTheme('minimal-dark')}
                                >
                                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', backgroundColor: '#94a3b8', marginRight: 6 }} /> {intl.formatMessage({ id: 'reel.slate', defaultMessage: 'Minimal Slate' })}
                                </button>
                            </div>
                        </div>

                        {/* Video Framing Picker */}
                        <div className={styles.configCard}>
                            <span className={styles.configCardTitle}>{intl.formatMessage({ id: 'reel.framing', defaultMessage: 'Video Framing' })}</span>
                            <div className={styles.themePicker}>
                                <button
                                    className={`${styles.themeOptionBtn} ${framingMode === 'cinema-focus' ? styles.activeTheme : ''}`}
                                    onClick={() => setFramingMode('cinema-focus')}
                                    data-tip={intl.formatMessage({ id: 'reel.focusHint', defaultMessage: 'Dominant vertical cinema crop (53% of screen, recommended for TikTok & Reels)' })}
                                >
                                    <Smartphone size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} /> {intl.formatMessage({ id: 'reel.focus', defaultMessage: 'Focus (4:5)' })}
                                </button>
                                <button
                                    className={`${styles.themeOptionBtn} ${framingMode === 'wide-fit' ? styles.activeTheme : ''}`}
                                    onClick={() => setFramingMode('wide-fit')}
                                    data-tip={intl.formatMessage({ id: 'reel.classicHint', defaultMessage: 'Classic 16:9 widescreen' })}
                                >
                                    <Film size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} /> {intl.formatMessage({ id: 'reel.classic', defaultMessage: 'Classic (16:9)' })}
                                </button>
                            </div>
                        </div>

                        {/* Auto Duration Info */}
                        <div className={styles.configCard}>
                            <span className={styles.configCardTitle}>{intl.formatMessage({ id: 'reel.timing', defaultMessage: 'Scene Timing' })}</span>
                            <div className={styles.autoDurationBadge}>
                                <div className={styles.durationRow}>
                                    <Lightbulb size={16} className={styles.durationIcon} />
                                    <span className={styles.durationTitle}>{intl.formatMessage({ id: 'reel.duration', defaultMessage: 'Auto Scene Duration:' })}</span>
                                    <strong className={styles.durationValue}>{intl.formatMessage({ id: 'reel.seconds', defaultMessage: '{count}s' }, { count: totalDurationSec })}</strong>
                                </div>
                                <p className={styles.durationDesc}>
                                    {intl.formatMessage({ id: 'reel.durationHint', defaultMessage: 'Automatically captures lead-in dialogue context and aftermath (minimum 10 seconds, optimized for TikTok & Reels retention).' })}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className={styles.modalFooter}>
                    {isExporting && (
                        <div className={styles.exportProgressBox}>
                            <div className={styles.spinnerSmall} />
                            <span>{intl.formatMessage({ id: 'reel.rendering', defaultMessage: 'Rendering 9:16 Video ({progress}%)...' }, { progress: exportProgress })}</span>
                        </div>
                    )}

                    <button
                        className={styles.downloadButton}
                        onClick={handleExportReel}
                        disabled={isExporting || (!effectiveVideoSource && !posterLoaded)}
                    >
                        <Download size={17} />
                        <span>{isExporting ? intl.formatMessage({ id: 'reel.exporting', defaultMessage: 'Exporting Clip...' }) : intl.formatMessage({ id: 'reel.export', defaultMessage: 'Export 9:16 Video (.mp4)' })}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};
