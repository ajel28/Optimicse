import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { fetch as streamFetch } from 'expo/fetch';
import { useAuth0 } from 'react-native-auth0';
import { apiUrl } from '../account-api';

// Events only invalidate the currently focused screen. Its normal authenticated
// requests still determine which records this account can read.
export default function useLiveUpdates(enabled = true) {
  const { user, getCredentials } = useAuth0();
  const subject = user?.sub;
  const [version, setVersion] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!enabled || !subject) return;
    let connection: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let refresh: ReturnType<typeof setTimeout> | undefined;
    let delay = 1500;

    function invalidate() {
      if (refresh) return;
      refresh = setTimeout(() => {
        refresh = undefined;
        setVersion(value => value + 1);
      }, 200);
    }

    async function connect() {
      const controller = new AbortController();
      connection = controller;
      const { signal } = controller;
      let watchdog = setTimeout(() => controller.abort(), 45000);
      try {
        const { accessToken } = await getCredentials();
        if (signal.aborted) return;
        const response = await streamFetch(apiUrl + '/api/events', {
          headers: { Authorization: 'Bearer ' + accessToken, Accept: 'text/event-stream' },
          signal,
        });
        if (!response.ok || !response.body) return;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done || signal.aborted) break;
          clearTimeout(watchdog);
          watchdog = setTimeout(() => controller.abort(), 45000);
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';
          for (const frame of frames) {
            if (/^event: (ready|change)\r?$/m.test(frame)) invalidate();
          }
          delay = 1500;
        }
      } catch {
        // Reconnect with current credentials after interruption or token expiry.
      } finally {
        clearTimeout(watchdog);
        controller.abort();
        if (connection === controller) {
          connection = undefined;
          retry = setTimeout(connect, delay);
          delay = Math.min(30000, delay * 2);
        }
      }
    }

    function stop() {
      clearTimeout(retry);
      clearTimeout(refresh);
      refresh = undefined;
      const previous = connection;
      connection = undefined;
      previous?.abort();
    }
    const subscription = AppState.addEventListener('change', state => {
      stop();
      if (state === 'active') void connect();
    });
    if (AppState.currentState !== 'background') void connect();
    // Other Express processes can write to the same database without emitting here.
    const fallback = setInterval(() => {
      if (AppState.currentState === 'active') invalidate();
    }, 60000);
    return () => {
      subscription.remove();
      clearInterval(fallback);
      stop();
    };
  }, [enabled, subject, getCredentials]));
  return version;
}
