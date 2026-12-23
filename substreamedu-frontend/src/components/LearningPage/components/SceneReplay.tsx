import React, { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import YouTube from 'react-youtube';
import { Play } from 'lucide-react';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import { formatTimestampSec } from '../../../utils/videoTimestampUtils';
import { resolveScene, SceneSource } from '../utils/sceneReplay';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';

export function SceneReplay(props: SceneSource & { context?: string | null }) {
    const intl = useIntl();
    const trigger = useRef<HTMLButtonElement>(null);
    const [state, setState] = useState<'closed' | 'loading' | 'ready' | 'failed'>('closed');
    const scene = resolveScene(props);

    useEffect(() => {
        if (state !== 'loading') return;
        const timer = window.setTimeout(() => setState('failed'), 15000);
        return () => window.clearTimeout(timer);
    }, [state]);

    if (!scene) return null;
    const title = intl.formatMessage({ id: 'scene.replay', defaultMessage: 'Replay scene' });
    const close = () => {
        setState('closed');
        trigger.current?.focus({ preventScroll: true });
    };
    const ready = () => setState(prev => prev === 'loading' ? 'ready' : prev);
    const failed = () => setState(prev => prev === 'closed' ? prev : 'failed');
    const time = formatTimestampSec(scene.start);

    return (
        <div className="my-3 flex justify-center">
            <Button ref={trigger} variant="secondary" type="button" aria-haspopup="dialog"
                onKeyDown={event => {
                    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
                }}
                onClick={() => setState('loading')}>
                <Play aria-hidden="true" /> {title} <span className="font-mono">{time}</span>
            </Button>
            {state !== 'closed' && (
                <Modal isOpen onClose={close} ariaLabel={title} size="lg">
                    <Modal.Header title={title + ' · ' + time} />
                    <Modal.Body>
                        {state === 'failed' ? (
                            <p role="status" className="text-mute">
                                {intl.formatMessage({ id: 'scene.failed', defaultMessage: 'Scene unavailable' })}
                            </p>
                        ) : scene.videoId ? (
                            <YouTube videoId={scene.videoId} title={title} iframeClassName="w-full aspect-video"
                                opts={{ width: '100%', height: 'auto', playerVars: { autoplay: 1, start: scene.start, playsinline: 1 } }}
                                onReady={ready} onError={failed} />
                        ) : (
                            <video controls autoPlay playsInline src={scene.src} aria-label={title}
                                className="w-full aspect-video" onError={failed} onCanPlay={ready}
                                onLoadedMetadata={({ currentTarget: media }) => {
                                    if (scene.start >= media.duration) return failed();
                                    media.currentTime = scene.start;
                                }} />
                        )}
                        {props.context && <p className="mt-3 text-body">{decodeHtmlEntities(props.context)}</p>}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button type="button" autoFocus onClick={close}>
                            {intl.formatMessage({ id: 'scene.back', defaultMessage: 'Back to card' })}
                        </Button>
                    </Modal.Footer>
                </Modal>
            )}
        </div>
    );
}
