/**
 * seechen.github.io
 * https://github.com/SeeChen/seechen.github.io
 *
 * Copyright (C) 2024-2026 LEE SEE CHEN.
 *
 * This file is licensed under the MIT + No Capture License (MITNC-1.1).
 *
 * SPDX-License-Identifier: LicenseRef-MITNC-1.1
 * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
 */

/**
 * @fileoverview Constrained native fMP4 HLS VOD playback service.
 */

import { SEECHEN_RESOURCE } from './resource.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString, isPlainObject } from '../util/type.js';

const HLS_MIME_TYPE = 'application/vnd.apple.mpegurl';
const DEFAULT_PRELOAD_MARGIN = '100% 0px';
const QUOTA_APPEND_RETRY_LIMIT = 1;
export const SEECHEN_MEDIA_STATE_EVENT = 'seechen:media-statechange';
const UNSUPPORTED_PLAYLIST_TAGS = Object.freeze([
    '#EXT-X-BYTERANGE',
    '#EXT-X-DISCONTINUITY',
    '#EXT-X-I-FRAMES-ONLY',
    '#EXT-X-KEY',
    '#EXT-X-MEDIA:',
    '#EXT-X-STREAM-INF',
]);

/**
 * Resolves one quoted URI from an HLS attribute list.
 * @param {string} line
 * @return {string}
 */
function parseUriAttribute(line) {
    const match = line.match(/(?:^|,)URI=(?:"([^"]+)"|([^,]+))/);
    return (match?.[1] || match?.[2] || '').trim();
}

/**
 * Resolves one playlist URI relative to its manifest.
 * @param {string} path
 * @param {string} playlistUrl
 * @return {string}
 */
function resolvePlaylistUrl(path, playlistUrl) {
    return new URL(path, playlistUrl).href;
}

/**
 * Parses the SeeChen single-rendition fMP4 VOD playlist profile.
 * @param {string} source
 * @param {string} playlistUrl
 * @return {!Object}
 */
function parsePlaylist(source, playlistUrl) {
    const lines = source.replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    if (lines[0] !== '#EXTM3U') {
        throw new Error('The media playlist must begin with #EXTM3U.');
    }

    const unsupportedTag = lines.find((line) => {
        return UNSUPPORTED_PLAYLIST_TAGS.some((tag) => line.startsWith(tag));
    });

    if (unsupportedTag) {
        throw new Error(`Unsupported media playlist tag: ${unsupportedTag}`);
    }

    let version = 0;
    let targetDuration = 0;
    let initializationPath = '';
    let pendingDuration = null;
    let timelinePosition = 0;
    let isVod = false;
    let hasEndList = false;
    const segments = [];

    lines.forEach((line) => {
        if (line.startsWith('#EXT-X-VERSION:')) {
            version = Number(line.slice('#EXT-X-VERSION:'.length));
            return;
        }

        if (line.startsWith('#EXT-X-TARGETDURATION:')) {
            targetDuration = Number(
                line.slice('#EXT-X-TARGETDURATION:'.length),
            );
            return;
        }

        if (line === '#EXT-X-PLAYLIST-TYPE:VOD') {
            isVod = true;
            return;
        }

        if (line.startsWith('#EXT-X-MAP:')) {
            initializationPath = parseUriAttribute(
                line.slice('#EXT-X-MAP:'.length),
            );
            return;
        }

        if (line.startsWith('#EXTINF:')) {
            pendingDuration = Number(
                line.slice('#EXTINF:'.length).split(',')[0],
            );
            return;
        }

        if (line === '#EXT-X-ENDLIST') {
            hasEndList = true;
            return;
        }

        if (line.startsWith('#')) {
            return;
        }

        if (!Number.isFinite(pendingDuration) || pendingDuration <= 0) {
            throw new Error(`Media segment is missing EXTINF: ${line}`);
        }

        segments.push(Object.freeze({
            duration: pendingDuration,
            end: timelinePosition + pendingDuration,
            start: timelinePosition,
            url: resolvePlaylistUrl(line, playlistUrl),
        }));
        timelinePosition += pendingDuration;
        pendingDuration = null;
    });

    if (
        !Number.isInteger(version) ||
        version < 6 ||
        !Number.isFinite(targetDuration) ||
        targetDuration <= 0 ||
        !isVod ||
        !hasEndList ||
        !initializationPath ||
        pendingDuration !== null ||
        segments.length === 0
    ) {
        throw new Error(
            'The playlist must be version 6+ fMP4 VOD with MAP, ' +
            'TARGETDURATION, media segments, and ENDLIST.',
        );
    }

    return Object.freeze({
        duration: timelinePosition,
        initializationUrl: resolvePlaylistUrl(
            initializationPath,
            playlistUrl,
        ),
        segments: Object.freeze(segments),
        targetDuration,
        version,
    });
}

/**
 * Waits for a one-shot event or cancellation.
 * @param {!EventTarget} target
 * @param {string} eventName
 * @param {!AbortSignal} signal
 * @return {!Promise<void>}
 */
function waitForEvent(target, eventName, signal) {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(signal.reason || new DOMException('Aborted', 'AbortError'));
            return;
        }

        const cleanup = () => {
            target.removeEventListener(eventName, handleEvent);
            target.removeEventListener('error', handleError);
            signal.removeEventListener('abort', handleAbort);
        };
        const handleEvent = () => {
            cleanup();
            resolve();
        };
        const handleError = () => {
            cleanup();
            reject(new Error(`Media event failed before ${eventName}.`));
        };
        const handleAbort = () => {
            cleanup();
            reject(signal.reason || new DOMException('Aborted', 'AbortError'));
        };

        target.addEventListener(eventName, handleEvent, { once: true });
        target.addEventListener('error', handleError, { once: true });
        signal.addEventListener('abort', handleAbort, { once: true });
    });
}

/**
 * Runs one SourceBuffer operation after its current update completes.
 * @param {!SourceBuffer} sourceBuffer
 * @param {function(): void} operation
 * @param {!AbortSignal} signal
 * @return {!Promise<void>}
 */
async function updateSourceBuffer(sourceBuffer, operation, signal) {
    if (sourceBuffer.updating) {
        await waitForEvent(sourceBuffer, 'updateend', signal);
    }

    operation();
    await waitForEvent(sourceBuffer, 'updateend', signal);
}

/**
 * Returns buffered media remaining after the current position.
 * @param {!HTMLVideoElement} video
 * @return {number}
 */
function getBufferedAhead(video) {
    for (let index = 0; index < video.buffered.length; index++) {
        if (
            video.currentTime >= video.buffered.start(index) - 0.1 &&
            video.currentTime <= video.buffered.end(index) + 0.1
        ) {
            return Math.max(
                0,
                video.buffered.end(index) - video.currentTime,
            );
        }
    }

    return 0;
}

/**
 * Checks whether a media time is already buffered.
 * @param {!HTMLVideoElement} video
 * @param {number} time
 * @return {boolean}
 */
function isTimeBuffered(video, time) {
    for (let index = 0; index < video.buffered.length; index++) {
        if (
            time >= video.buffered.start(index) - 0.1 &&
            time <= video.buffered.end(index) + 0.1
        ) {
            return true;
        }
    }

    return false;
}

/**
 * Finds the segment containing a media time.
 * @param {!Array<!Object>} segments
 * @param {number} time
 * @return {number}
 */
function findSegmentIndex(segments, time) {
    const index = segments.findIndex((segment) => time < segment.end);
    return index < 0 ? segments.length - 1 : index;
}

/**
 * Validates configurable buffering limits.
 * @param {*} bufferConfig
 * @return {!Object}
 */
function normalizeBufferConfig(bufferConfig) {
    if (
        !isPlainObject(bufferConfig) ||
        !Number.isFinite(bufferConfig.LOW_WATER_SECONDS) ||
        !Number.isFinite(bufferConfig.HIGH_WATER_SECONDS) ||
        !Number.isFinite(bufferConfig.BACK_BUFFER_SECONDS) ||
        bufferConfig.LOW_WATER_SECONDS <= 0 ||
        bufferConfig.HIGH_WATER_SECONDS <= bufferConfig.LOW_WATER_SECONDS ||
        bufferConfig.BACK_BUFFER_SECONDS <= 0
    ) {
        throw new TypeError('Invalid fMP4 VOD buffer configuration.');
    }

    return Object.freeze({
        back: bufferConfig.BACK_BUFFER_SECONDS,
        high: bufferConfig.HIGH_WATER_SECONDS,
        low: bufferConfig.LOW_WATER_SECONDS,
    });
}

/**
 * Validates the supported player configuration.
 * @param {*} config
 * @return {!Object}
 */
function normalizePlayerConfig(config) {
    if (
        !isPlainObject(config) ||
        !isNonEmptyString(config.PLAYLIST) ||
        !isNonEmptyString(config.MIME_TYPE) ||
        !isNonEmptyString(config.POSTER)
    ) {
        throw new TypeError(
            'fMP4 VOD requires PLAYLIST, MIME_TYPE, and POSTER.',
        );
    }

    const resolveText = typeof config.RESOLVE_TEXT === 'function' ?
        config.RESOLVE_TEXT :
        (state) => String(config.TEXT?.[state.toUpperCase()] || '');

    return Object.freeze({
        buffer: normalizeBufferConfig(config.BUFFER),
        mimeType: config.MIME_TYPE,
        playlist: config.PLAYLIST,
        poster: config.POSTER,
        preloadMargin: isNonEmptyString(config.PRELOAD_MARGIN) ?
            config.PRELOAD_MARGIN : DEFAULT_PRELOAD_MARGIN,
        resolveText,
    });
}

/**
 * Creates one lazy, lifecycle-bound fMP4 VOD player.
 * @param {!HTMLVideoElement} video
 * @param {!Object} config
 * @param {{signal: (!AbortSignal|undefined), statusElement: (?Element|undefined)}=} options
 * @return {Function}
 */
function attachPlayer(video, config, options = {}) {
    if (!(video instanceof HTMLVideoElement)) {
        throw new TypeError('fMP4 VOD requires an HTMLVideoElement.');
    }

    const playerConfig = normalizePlayerConfig(config);
    const lifecycleSignal = options.signal;
    const statusElement = options.statusElement || null;
    const controller = new AbortController();
    let activeFetchController = null;
    let initializePromise = null;
    let mediaSource = null;
    let sourceBuffer = null;
    let objectUrl = '';
    let observer = null;
    let playlist = null;
    let nextSegmentIndex = 0;
    let currentState = '';
    let isPumping = false;
    let pendingSegmentIndex = null;
    let isDetached = false;

    /** Updates visible and machine-readable player state. */
    function setState(state, message = null) {
        if (isDetached) {
            return;
        }

        const resolvedMessage = message ?? playerConfig.resolveText(state);
        const previousState = currentState || null;
        video.dataset.seechenMediaState = state;

        if (state !== currentState) {
            currentState = state;
            logger.debug('fMP4 VOD player state changed.', {
                playlist: playerConfig.playlist,
                previousState,
                state,
            });
        }

        if (statusElement) {
            statusElement.textContent = resolvedMessage;
            statusElement.hidden = !resolvedMessage;
        }

        video.dispatchEvent(new CustomEvent(SEECHEN_MEDIA_STATE_EVENT, {
            detail: Object.freeze({
                message: resolvedMessage,
                state,
            }),
        }));
    }

    /** Fetches media bytes with seek and lifecycle cancellation. */
    async function fetchBytes(path) {
        activeFetchController?.abort();
        const requestController = new AbortController();
        activeFetchController = requestController;
        const abortFetch = () => requestController.abort();
        controller.signal.addEventListener('abort', abortFetch, { once: true });

        try {
            const response = await SEECHEN_RESOURCE.request(path, {
                signal: requestController.signal,
                timeoutMs: 30000,
            });
            return await response.arrayBuffer();
        } finally {
            controller.signal.removeEventListener('abort', abortFetch);

            if (activeFetchController === requestController) {
                activeFetchController = null;
            }
        }
    }

    /**
     * Removes old frames while retaining the requested playback history.
     * @param {number=} retainedSeconds
     * @return {!Promise<boolean>}
     */
    async function trimBackBuffer(
        retainedSeconds = playerConfig.buffer.back,
    ) {
        if (!sourceBuffer || video.currentTime <= retainedSeconds) {
            return false;
        }

        const removeEnd = video.currentTime - retainedSeconds;

        if (removeEnd > 0 && video.buffered.length > 0) {
            await updateSourceBuffer(
                sourceBuffer,
                () => sourceBuffer.remove(0, removeEnd),
                controller.signal,
            );
            logger.debug('fMP4 VOD back buffer trimmed.', {
                currentTime: video.currentTime,
                removeEnd,
                retainedSeconds,
            });
            return true;
        }

        return false;
    }

    /** Appends bytes and retries once after an aggressive quota cleanup. */
    async function appendBytes(bytes) {
        let retryCount = 0;

        while (!controller.signal.aborted) {
            try {
                await updateSourceBuffer(
                    sourceBuffer,
                    () => sourceBuffer.appendBuffer(bytes),
                    controller.signal,
                );

                if (retryCount > 0) {
                    logger.info('fMP4 VOD buffer quota recovery succeeded.', {
                        byteLength: bytes.byteLength,
                        retryCount,
                    });
                }

                return;
            } catch (error) {
                const isQuotaExceeded =
                    error?.name === 'QuotaExceededError';

                if (
                    !isQuotaExceeded ||
                    retryCount >= QUOTA_APPEND_RETRY_LIMIT
                ) {
                    throw error;
                }

                retryCount++;
                const retainedSeconds = Math.min(
                    playerConfig.buffer.back,
                    playerConfig.buffer.low,
                );
                logger.warn(
                    'fMP4 VOD buffer quota exceeded; attempting recovery.',
                    {
                        byteLength: bytes.byteLength,
                        retainedSeconds,
                        retryCount,
                    },
                );
                const wasTrimmed = await trimBackBuffer(retainedSeconds);
                logger.debug('fMP4 VOD buffer append will retry.', {
                    retryCount,
                    wasTrimmed,
                });
            }
        }

        throw controller.signal.reason ||
            new DOMException('Aborted', 'AbortError');
    }

    /** Marks a completely appended VOD stream as ended for the media element. */
    function endMediaSourceIfComplete() {
        if (
            !mediaSource ||
            !playlist ||
            !sourceBuffer ||
            sourceBuffer.updating ||
            mediaSource.readyState !== 'open' ||
            pendingSegmentIndex !== null ||
            nextSegmentIndex < playlist.segments.length
        ) {
            return;
        }

        mediaSource.endOfStream();
        logger.info('fMP4 VOD media stream ended successfully.', {
            duration: playlist.duration,
            segmentCount: playlist.segments.length,
        });
    }

    /** Clears buffered frames before loading a non-buffered seek target. */
    async function clearBuffer() {
        if (!sourceBuffer || video.buffered.length === 0) {
            return;
        }

        logger.debug('fMP4 VOD buffer clearing for an unbuffered seek.', {
            currentTime: video.currentTime,
            duration: playlist.duration,
        });
        await updateSourceBuffer(
            sourceBuffer,
            () => sourceBuffer.remove(0, playlist.duration),
            controller.signal,
        );
    }

    /** Loads segments until the configured forward buffer is full. */
    async function pumpSegments() {
        if (isPumping || !playlist || !sourceBuffer) {
            return;
        }

        isPumping = true;

        try {
            if (pendingSegmentIndex !== null) {
                logger.debug('Restarting fMP4 VOD buffer around seek target.', {
                    currentTime: video.currentTime,
                    segmentIndex: pendingSegmentIndex,
                });
                nextSegmentIndex = pendingSegmentIndex;
                pendingSegmentIndex = null;
                activeFetchController?.abort();
                await clearBuffer();
            }

            const pumpStartIndex = nextSegmentIndex;
            logger.debug('fMP4 VOD buffer pump started.', {
                bufferedAhead: getBufferedAhead(video),
                currentTime: video.currentTime,
                segmentIndex: pumpStartIndex,
            });

            while (
                !controller.signal.aborted &&
                nextSegmentIndex < playlist.segments.length &&
                getBufferedAhead(video) < playerConfig.buffer.high
            ) {
                const segmentIndex = nextSegmentIndex;
                const bytes = await fetchBytes(
                    playlist.segments[segmentIndex].url,
                );

                if (
                    controller.signal.aborted ||
                    pendingSegmentIndex !== null
                ) {
                    return;
                }

                await appendBytes(bytes);
                nextSegmentIndex = segmentIndex + 1;
                setState('ready');
            }

            await trimBackBuffer();
            endMediaSourceIfComplete();
            logger.debug('fMP4 VOD buffer pump completed.', {
                appendedSegments: nextSegmentIndex - pumpStartIndex,
                bufferedAhead: getBufferedAhead(video),
                nextSegmentIndex,
            });

        } catch (error) {
            // A timeout while reading the response body can also be an AbortError.
            const wasCancelled = controller.signal.aborted ||
                pendingSegmentIndex !== null;

            if (!wasCancelled) {
                setState('error');
                logger.error('Failed to buffer fMP4 VOD media.', error, {
                    currentTime: video.currentTime,
                    nextSegmentIndex,
                });
            } else {
                logger.debug('fMP4 VOD buffer pump cancelled.', {
                    currentTime: video.currentTime,
                    nextSegmentIndex,
                });
            }
        } finally {
            isPumping = false;

            if (
                !controller.signal.aborted &&
                pendingSegmentIndex !== null
            ) {
                void pumpSegments();
            }
        }
    }

    /** Requests more media when playback approaches the buffer edge. */
    function handlePlaybackProgress() {
        if (getBufferedAhead(video) < playerConfig.buffer.low) {
            void pumpSegments();
        }
    }

    /** Reloads the timeline around a non-buffered seek position. */
    function handleSeeking() {
        if (!playlist || isTimeBuffered(video, video.currentTime)) {
            logger.debug('fMP4 VOD seek target is already buffered.', {
                currentTime: video.currentTime,
            });
            handlePlaybackProgress();
            return;
        }

        setState('loading');
        pendingSegmentIndex = findSegmentIndex(
            playlist.segments,
            video.currentTime,
        );
        logger.info('fMP4 VOD loading an unbuffered seek target.', {
            currentTime: video.currentTime,
            segmentIndex: pendingSegmentIndex,
        });
        activeFetchController?.abort();
        void pumpSegments();
    }

    /** Reflects successful native media initialization. */
    function handleLoadedMetadata() {
        setState('ready');
    }

    /** Reflects a temporary playback buffer shortage. */
    function handleWaiting() {
        if (
            playlist &&
            nextSegmentIndex >= playlist.segments.length &&
            video.currentTime >= playlist.duration - 0.25
        ) {
            setState('ready');
            return;
        }

        if (currentState !== 'loading') {
            logger.warn('fMP4 VOD playback is waiting for buffered media.', {
                bufferedAhead: getBufferedAhead(video),
                currentTime: video.currentTime,
                nextSegmentIndex,
            });
        }

        setState('loading');
        handlePlaybackProgress();
    }

    /** Clears temporary loading state when playback can continue. */
    function handleCanPlay() {
        setState('ready');
    }

    /** Reflects media-element failures for both playback paths. */
    function handleVideoError() {
        if (!controller.signal.aborted) {
            setState('error');
            logger.error(
                'The fMP4 VOD media element reported an error.',
                video.error,
                {
                    code: video.error?.code || null,
                    message: video.error?.message || '',
                    networkState: video.networkState,
                    readyState: video.readyState,
                },
            );
        }
    }

    /** Initializes native HLS when the runtime exposes it. */
    function initializeNativeHls() {
        logger.info('Initializing fMP4 VOD with native HLS playback.', {
            playlist: playerConfig.playlist,
        });
        video.src = playerConfig.playlist;
        video.load();
    }

    /** Releases the temporary MediaSource URL once the video has taken it. */
    function releaseObjectUrl() {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = '';
        }
    }

    /** Initializes the constrained MSE playback path. */
    async function initializeMse() {
        if (
            typeof MediaSource === 'undefined' ||
            !MediaSource.isTypeSupported(playerConfig.mimeType)
        ) {
            logger.warn('fMP4 VOD MSE playback is unsupported.', {
                mimeType: playerConfig.mimeType,
            });
            setState('unsupported');
            return;
        }

        logger.info('Initializing fMP4 VOD with MSE playback.', {
            mimeType: playerConfig.mimeType,
            playlist: playerConfig.playlist,
        });

        const response = await SEECHEN_RESOURCE.request(
            playerConfig.playlist,
            { signal: controller.signal },
        );
        const source = await response.text();
        controller.signal.throwIfAborted();

        playlist = parsePlaylist(source, response.url);
        logger.info('fMP4 VOD playlist loaded.', {
            duration: playlist.duration,
            segmentCount: playlist.segments.length,
            targetDuration: playlist.targetDuration,
            version: playlist.version,
        });
        mediaSource = new MediaSource();
        objectUrl = URL.createObjectURL(mediaSource);

        try {
            video.src = objectUrl;
            video.load();
            await waitForEvent(mediaSource, 'sourceopen', controller.signal);
        } finally {
            releaseObjectUrl();
        }
        controller.signal.throwIfAborted();
        logger.debug('fMP4 VOD MediaSource opened.', {
            readyState: mediaSource.readyState,
        });

        sourceBuffer = mediaSource.addSourceBuffer(playerConfig.mimeType);
        mediaSource.duration = playlist.duration;

        const initializationBytes = await fetchBytes(
            playlist.initializationUrl,
        );
        await appendBytes(initializationBytes);
        logger.debug('fMP4 VOD initialization segment appended.', {
            byteLength: initializationBytes.byteLength,
        });
        await pumpSegments();
    }

    /** Starts the selected playback implementation once. */
    function initialize() {
        if (initializePromise || controller.signal.aborted) {
            return;
        }

        logger.debug('fMP4 VOD lazy initialization started.', {
            playlist: playerConfig.playlist,
        });
        setState('loading');
        initializePromise = Promise.resolve()
            .then(() => {
                controller.signal.throwIfAborted();
                if (video.canPlayType(HLS_MIME_TYPE)) {
                    initializeNativeHls();
                    return;
                }

                return initializeMse();
            })
            .catch((error) => {
                if (controller.signal.aborted) {
                    logger.debug('fMP4 VOD initialization cancelled.', {
                        playlist: playerConfig.playlist,
                    });
                    return;
                }

                setState('error');
                logger.error('Failed to initialize fMP4 VOD playback.', error, {
                    mimeType: playerConfig.mimeType,
                    playlist: playerConfig.playlist,
                });
            });
    }

    /** Releases media, requests, listeners, and object URLs. */
    function detach() {
        if (isDetached) {
            return;
        }

        isDetached = true;
        const playbackPath = mediaSource ?
            'mse' : (video.currentSrc ? 'native-hls' : 'uninitialized');
        logger.info('Detaching fMP4 VOD player.', {
            currentTime: video.currentTime,
            playbackPath,
            playlist: playerConfig.playlist,
        });
        observer?.disconnect();
        observer = null;
        controller.abort();
        activeFetchController?.abort();

        video.removeEventListener('play', handlePlaybackProgress);
        video.removeEventListener('timeupdate', handlePlaybackProgress);
        video.removeEventListener('waiting', handleWaiting);
        video.removeEventListener('seeking', handleSeeking);
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        video.removeEventListener('canplay', handleCanPlay);
        video.removeEventListener('playing', handleCanPlay);
        video.removeEventListener('error', handleVideoError);

        lifecycleSignal?.removeEventListener('abort', detach);

        video.removeAttribute('src');
        video.load();
        releaseObjectUrl();
    }

    video.poster = playerConfig.poster;
    logger.debug('fMP4 VOD player attached for lazy loading.', {
        mimeType: playerConfig.mimeType,
        playlist: playerConfig.playlist,
        preloadMargin: playerConfig.preloadMargin,
    });
    video.addEventListener('play', handlePlaybackProgress);
    video.addEventListener('timeupdate', handlePlaybackProgress);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('seeking', handleSeeking);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('playing', handleCanPlay);
    video.addEventListener('error', handleVideoError);
    lifecycleSignal?.addEventListener('abort', detach, { once: true });
    observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
            logger.debug('fMP4 VOD entered the preload boundary.', {
                playlist: playerConfig.playlist,
            });
            observer?.disconnect();
            observer = null;
            initialize();
        }
    }, {
        rootMargin: playerConfig.preloadMargin,
        threshold: 0,
    });
    setState('idle');

    if (lifecycleSignal?.aborted) {
        detach();
        return detach;
    }

    observer.observe(video);
    return detach;
}

export const SEECHEN_FMP4_VOD_PLAYER = Object.freeze({
    attach: attachPlayer,
});
