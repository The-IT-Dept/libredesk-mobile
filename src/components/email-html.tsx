import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { radius, useColors } from '@/lib/theme';
import { T } from './ui';

const COLLAPSED = 420;

// Reports the document height so the WebView can size itself to the email.
const MEASURE = `
  (function () {
    const send = () => window.ReactNativeWebView.postMessage(String(Math.ceil(document.documentElement.scrollHeight)));
    new ResizeObserver(send).observe(document.body);
    window.addEventListener('load', send);
    document.querySelectorAll('img').forEach((i) => i.addEventListener('load', send));
    send();
  })();
  true;
`;

// An email's original HTML (tables, images, signatures), like the web app shows it: on a light
// card, links opening in the browser, collapsed when long.
export function EmailHtml({ html }: { html: string }) {
  const c = useColors();
  const [height, setHeight] = useState(60);
  const [expanded, setExpanded] = useState(false);
  const doc = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>
  html,body{margin:0;padding:0;background:#fff;color:#111;font:15px/1.45 -apple-system,system-ui,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}
  body{padding:10px 12px}
  img{max-width:100%!important;height:auto!important}
  table{max-width:100%!important}
  pre{white-space:pre-wrap}
  blockquote{margin:6px 0;padding-left:10px;border-left:3px solid #ddd;color:#555}
  a{color:#0066CC}
</style></head><body>${html}</body></html>`;
  const shown = expanded ? height : Math.min(height, COLLAPSED);
  return (
    <View style={{ borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#fff', marginTop: 2 }}>
      <WebView
        originWhitelist={['*']}
        source={{ html: doc }}
        style={{ height: shown, width: '100%', backgroundColor: '#fff' }}
        scrollEnabled={false}
        injectedJavaScript={MEASURE}
        onMessage={(e: WebViewMessageEvent) => {
          const h = Number(e.nativeEvent.data);
          if (h > 0 && Math.abs(h - height) > 2) setHeight(h);
        }}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url === 'about:blank' || req.url.startsWith('data:')) return true;
          WebBrowser.openBrowserAsync(req.url);
          return false;
        }}
        setSupportMultipleWindows={false}
        javaScriptEnabled
      />
      {height > COLLAPSED ? (
        <Pressable onPress={() => setExpanded((v) => !v)} style={{ paddingVertical: 8, alignItems: 'center', backgroundColor: c.secondary }}>
          <T size={12} color={c.link}>
            {expanded ? 'Show less' : 'Show full email'}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}
