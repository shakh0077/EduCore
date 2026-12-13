import {defineConfig} from 'vite'
export default defineConfig({
 base:'/static/users/',publicDir:false,
 build:{outDir:'users/static/users',emptyOutDir:false,chunkSizeWarningLimit:1000,
 rolldownOptions:{input:{app:'frontend/main.jsx',export:'frontend/export.js'},output:{entryFileNames:'[name].js',chunkFileNames:'chunks/[name]-[hash].js'}}}
})
