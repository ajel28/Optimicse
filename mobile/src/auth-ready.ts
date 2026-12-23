import { TurboModuleRegistry } from 'react-native';
import { authAudience, authClientId, authDomain } from '../account-api';

/** Sign-in needs the native Auth0 module and a configured build. Expo Go has neither. */
export const authReady = Boolean(TurboModuleRegistry.get('A0Auth0') && authDomain && authClientId && authAudience);
