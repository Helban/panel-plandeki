import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
import { quoteTemplatePlugin } from './vite/quote-template.js';

export default defineConfig({ plugins: [quoteTemplatePlugin(), cloudflare()] });
