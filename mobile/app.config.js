module.exports = ({ config }) => {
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
