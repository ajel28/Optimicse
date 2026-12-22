module.exports = ({ config }) => {
  // Store builds must never silently use the simulator API or fallback tenant.
  if (process.env.OPTIMICSE_RELEASE === '1') {
    for (const key of ['API_URL', 'AUTH0_DOMAIN', 'AUTH0_CLIENT_ID', 'AUTH0_AUDIENCE']) {
      if (!process.env['EXPO_PUBLIC_' + key]?.trim()) throw new Error('Missing EXPO_PUBLIC_' + key);
    }
    const api = new URL(process.env.EXPO_PUBLIC_API_URL);
    if (api.protocol !== 'https:' || api.origin !== process.env.EXPO_PUBLIC_API_URL ||
        /^(localhost|127\.|0\.|\[::1\])|\.local$/i.test(api.hostname)) {
      throw new Error('Release builds require an HTTPS API origin without a trailing slash.');
    }
  }
  const domain = process.env.EXPO_PUBLIC_AUTH0_DOMAIN || 'dev-q0ifv2kkqu2dra0z.us.auth0.com';
  return {
    ...config,
    plugins: [
      ...(config.plugins || []).filter((plugin) => !['react-native-auth0', 'expo-dev-client', 'expo-router'].includes(Array.isArray(plugin) ? plugin[0] : plugin)),
      'expo-dev-client',
      'expo-router',
      ['react-native-auth0', { domain, customScheme: 'optimicse-auth' }],
    ],
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
      },
    },
  };
};
