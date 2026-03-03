import { API_VERSION } from '../../../packages/contracts/src/index.js';

export function apiHealth() {
  return {
    service: 'api',
    version: API_VERSION,
    status: 'ok'
  };
}
