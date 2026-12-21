import { registerRootComponent } from 'expo';

import App from './App';
import { Scenarios } from './e2e/Scenarios';

registerRootComponent(process.env.EXPO_PUBLIC_E2E ? Scenarios : App);
