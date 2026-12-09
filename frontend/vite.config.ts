import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vite';
import svgr from "vite-plugin-svgr";
import tsconfigPaths from 'vite-tsconfig-paths';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [ svgr(), react(), tsconfigPaths({root: __dirname})],
  resolve: {
    alias: {
      $fonts: resolve('./src/vendor/fonts'),
      $assets: resolve('./src/assets'),
    }
  },
  build: {
    assetsInlineLimit:0,
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Абсолютный путь, где Sass ищет @use/@import; раньше был относительный './src/scss/variables' - работал только если .scss лежал в той же папке, а теперь "variables" находится из любого файла
        loadPaths: [resolve(__dirname, 'src/scss')],
        // Подставляется в начало каждого .scss: переменные и миксины доступны без явного @use в каждом файле
        additionalData: `
          @use "variables" as *;
          @use "mixins";
        `,
      },

    }
  },

})
