import axios from 'axios';
import { FreeLyricsService } from './FreeLyricsService';
import { YouTubeMusicService } from './YouTubeMusicService';
import { debugLog, debugError } from '../utils/debug';

export interface EnhancedSong {
    id: string;
    title: string;
    artist: string;
    album?: string;
    year?: number;
    genre?: string[];
    difficulty?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
    /** What the visitor typed to find the song: it often names the artist better than the video does. */
    searchQuery?: string;

    lyrics?: {
        text: string;
        source: 'local' | 'backend';
    };

    audio?: {
        youtubeUrl?: string;
        previewUrl?: string;
    };

    metadata?: {
        language?: string;
        explicit?: boolean;
        popularity?: number;
        imageUrl?: string;
    };
}

export interface SearchOptions {
    query: string;
    filters?: {
        artist?: string;
        genre?: string[];
        yearFrom?: number;
        yearTo?: number;
        difficulty?: string[];
        hasLyrics?: boolean;
    };
    limit?: number;
}



export class EnhancedSongSearchService {
    private static readonly MUSIXMATCH_API_BASE = 'https://api.musixmatch.com/ws/1.1';
    private static readonly MUSIXMATCH_KEY = 'your_musixmatch_key_here'; 

    /** Searches YouTube. Failures reach the caller, so they are not shown as "nothing found". */
    static async searchSongs(options: SearchOptions): Promise<EnhancedSong[]> {
        debugLog('Starting song search for:', options.query);
        const results = await YouTubeMusicService.searchMusic(options.query, 20);
        debugLog(`YouTube search successful: ${results.length} results`);
        return this.applyFilters(results, options.filters)
            .slice(0, options.limit || 50)
            .map(song => ({ ...song, searchQuery: options.query }));
    }

    /** Null means that the song has no known lyrics; a failed source is an error. */
    static getLyrics(artist: string, title: string, query?: string): Promise<{ text: string; source: string } | null> {
        return FreeLyricsService.getLyrics(artist, title, query);
    }

    private static async getMusixmatchLyrics(artist: string, title: string): Promise<string | null> {
        if (!this.MUSIXMATCH_KEY || this.MUSIXMATCH_KEY === 'your_musixmatch_key_here') {
            return null;
        }

        try {
            const searchResponse = await axios.get(
                `${this.MUSIXMATCH_API_BASE}/track.search`,
                {
                    params: {
                        q_artist: artist,
                        q_track: title,
                        apikey: this.MUSIXMATCH_KEY
                    }
                }
            );

            const tracks = searchResponse.data.message?.body?.track_list;
            if (!tracks || tracks.length === 0) {
                return null;
            }

            const trackId = tracks[0].track.track_id;

            const lyricsResponse = await axios.get(
                `${this.MUSIXMATCH_API_BASE}/track.lyrics.get`,
                {
                    params: {
                        track_id: trackId,
                        apikey: this.MUSIXMATCH_KEY
                    }
                }
            );

            return lyricsResponse.data.message?.body?.lyrics?.lyrics_body || null;
        } catch (error) {
            debugError('Musixmatch lyrics error:', error);
            return null;
        }
    }

    private static applyFilters(songs: EnhancedSong[], filters?: SearchOptions['filters']): EnhancedSong[] {
        if (!filters) return songs;

        return songs.filter(song => {
            if (filters.artist && !song.artist.toLowerCase().includes(filters.artist.toLowerCase())) {
                return false;
            }

            if (filters.yearFrom && song.year && song.year < filters.yearFrom) {
                return false;
            }

            if (filters.yearTo && song.year && song.year > filters.yearTo) {
                return false;
            }

            if (filters.difficulty?.length && song.difficulty && !filters.difficulty.includes(song.difficulty)) {
                return false;
            }

            if (filters.hasLyrics && !song.lyrics?.text) {
                return false;
            }

            if (filters.genre?.length && song.genre) {
                const hasMatchingGenre = song.genre.some(g =>
                    filters.genre!.some(fg => g.toLowerCase().includes(fg.toLowerCase()))
                );
                if (!hasMatchingGenre) return false;
            }

            return true;
        });
    }

    private static parseYear(dateString?: string): number | undefined {
        if (!dateString) return undefined;
        const match = dateString.match(/\d{4}/);
        return match ? parseInt(match[0]) : undefined;
    }
}
