import { defineConfig } from 'vite';

// published at artkelmendi.github.io/luani/; on your own domain, set base to '/'
export default defineConfig(({ command, isPreview }) => ({ base: command === 'build' || isPreview ? '/luani/' : '/' }));
