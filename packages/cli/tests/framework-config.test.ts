import { test, expect, describe } from 'bun:test';
import { loadFrameworkConfigs, getFrameworkConfig, getFrameworkSelectOptions } from '../src/lib/framework-config.js';
import type { Framework } from '../src/types.js';

describe('framework-config.ts', () => {
  describe('loadFrameworkConfigs', () => {
    test('returns a Map with all 6 framework keys', () => {
      const configs = loadFrameworkConfigs();
      expect(configs.size).toBe(6);

      const expected: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack', 'react-spa', 'vanilla'];
      for (const fw of expected) {
        expect(configs.has(fw)).toBe(true);
      }
    });

    test('each config has required metadata fields', () => {
      const configs = loadFrameworkConfigs();
      for (const [fw, config] of configs) {
        expect(config.metadata.name).toBeTruthy();
        expect(config.metadata.framework).toBe(fw);
        expect(config.metadata.integration).toBeTruthy();
        expect(config.metadata.docsUrl).toBeTruthy();
      }
    });

    test('each config has detection info', () => {
      const configs = loadFrameworkConfigs();
      for (const [, config] of configs) {
        expect(config.detection.packageName).toBeTruthy();
      }
    });

    test('each config has srcDir probes', () => {
      const configs = loadFrameworkConfigs();
      for (const [, config] of configs) {
        expect(config.srcDir).toBeDefined();
        expect(typeof config.srcDir.fallback).toBe('string');
      }
    });

    test('each config has environment info', () => {
      const configs = loadFrameworkConfigs();
      for (const [, config] of configs) {
        expect(typeof config.environment.requiresServerSecret).toBe('boolean');
        expect(Array.isArray(config.environment.envVars)).toBe(true);
        expect(config.environment.envVars.length).toBeGreaterThan(0);
      }
    });

    test('each config has UI info', () => {
      const configs = loadFrameworkConfigs();
      for (const [, config] of configs) {
        expect(config.ui.label).toBeTruthy();
        expect(config.ui.hint).toBeTruthy();
        expect(config.ui.successMessage).toBeTruthy();
        expect(Array.isArray(config.ui.nextSteps)).toBe(true);
        expect(config.ui.nextSteps.length).toBeGreaterThan(0);
      }
    });
  });

  describe('SSR vs SPA classification', () => {
    test('SPA configs have requiresServerSecret: false', () => {
      const spaFrameworks: Framework[] = ['react-spa', 'vanilla'];
      for (const fw of spaFrameworks) {
        const config = getFrameworkConfig(fw);
        expect(config.environment.requiresServerSecret).toBe(false);
      }
    });

    test('SSR configs have requiresServerSecret: true', () => {
      const ssrFrameworks: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack'];
      for (const fw of ssrFrameworks) {
        const config = getFrameworkConfig(fw);
        expect(config.environment.requiresServerSecret).toBe(true);
      }
    });

    test('SPA configs use oidc-client-ts integration', () => {
      const spaFrameworks: Framework[] = ['react-spa', 'vanilla'];
      for (const fw of spaFrameworks) {
        const config = getFrameworkConfig(fw);
        expect(config.metadata.integration).toBe('oidc-client-ts');
      }
    });

    test('SSR configs use authjs integration', () => {
      const ssrFrameworks: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack'];
      for (const fw of ssrFrameworks) {
        const config = getFrameworkConfig(fw);
        expect(config.metadata.integration).toBe('authjs');
      }
    });

    test('SPA configs do NOT have CLIENT_SECRET in envVars', () => {
      const spaFrameworks: Framework[] = ['react-spa', 'vanilla'];
      for (const fw of spaFrameworks) {
        const config = getFrameworkConfig(fw);
        const secretVars = config.environment.envVars.filter(v => v.key.includes('SECRET'));
        expect(secretVars.length).toBe(0);
      }
    });

    test('SSR configs have CLIENT_SECRET and AUTH_SECRET in envVars', () => {
      const ssrFrameworks: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack'];
      for (const fw of ssrFrameworks) {
        const config = getFrameworkConfig(fw);
        const clientSecret = config.environment.envVars.find(v => v.key === 'CISCO_CLIENT_SECRET');
        const authSecret = config.environment.envVars.find(v => v.key === 'AUTH_SECRET');
        expect(clientSecret).toBeDefined();
        expect(clientSecret?.isSecret).toBe(true);
        expect(authSecret).toBeDefined();
        expect(authSecret?.isSecret).toBe(true);
      }
    });
  });

  describe('getFrameworkConfig', () => {
    test('returns correct config for each framework', () => {
      const frameworks: Framework[] = ['sveltekit', 'nextjs', 'react-router', 'tanstack', 'react-spa', 'vanilla'];
      for (const fw of frameworks) {
        const config = getFrameworkConfig(fw);
        expect(config.metadata.framework).toBe(fw);
      }
    });

    test('throws for unknown framework', () => {
      expect(() => getFrameworkConfig('unknown' as Framework)).toThrow('No FrameworkConfig registered');
    });
  });

  describe('getFrameworkSelectOptions', () => {
    test('returns options for all 6 frameworks', () => {
      const options = getFrameworkSelectOptions();
      expect(options.length).toBe(6);
    });

    test('each option has value, label, and hint', () => {
      const options = getFrameworkSelectOptions();
      for (const opt of options) {
        expect(opt.value).toBeTruthy();
        expect(opt.label).toBeTruthy();
        expect(opt.hint).toBeTruthy();
      }
    });
  });

  describe('srcDir probes', () => {
    test('SvelteKit probes for src/routes', () => {
      const config = getFrameworkConfig('sveltekit');
      expect(config.srcDir.probes[0].path).toBe('src/routes');
      expect(config.srcDir.probes[0].result).toBe('src');
      expect(config.srcDir.fallback).toBe('src');
    });

    test('Next.js probes for src/app, src/pages, app, and pages', () => {
      const config = getFrameworkConfig('nextjs');
      expect(config.srcDir.probes.length).toBe(4);
      expect(config.srcDir.probes[0].path).toBe('src/app');
      expect(config.srcDir.probes[1].path).toBe('src/pages');
      expect(config.srcDir.probes[2].path).toBe('app');
      expect(config.srcDir.probes[2].result).toBe('');
      expect(config.srcDir.probes[3].path).toBe('pages');
      expect(config.srcDir.probes[3].result).toBe('');
      expect(config.srcDir.fallback).toBe('src');
    });

    test('React Router probes for app/', () => {
      const config = getFrameworkConfig('react-router');
      expect(config.srcDir.probes[0].path).toBe('app');
      expect(config.srcDir.probes[0].result).toBe('app');
      expect(config.srcDir.fallback).toBe('src');
    });

    test('TanStack probes for app/', () => {
      const config = getFrameworkConfig('tanstack');
      expect(config.srcDir.probes[0].path).toBe('app');
      expect(config.srcDir.probes[0].result).toBe('app');
      expect(config.srcDir.fallback).toBe('src');
    });
  });
});
