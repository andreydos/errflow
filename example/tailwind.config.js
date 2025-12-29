/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['JetBrains Mono', 'Fira Code', 'monospace'],
        display: ['Space Grotesk', 'sans-serif']
      },
      colors: {
        midnight: {
          50: '#f0f4ff',
          100: '#e0e8ff',
          200: '#c7d4fe',
          300: '#a4b8fc',
          400: '#8093f8',
          500: '#6171f2',
          600: '#4a4de6',
          700: '#3d3ccc',
          800: '#3434a4',
          900: '#2f3282',
          950: '#0a0b1a'
        },
        ember: {
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c'
        }
      }
    }
  },
  plugins: []
};

