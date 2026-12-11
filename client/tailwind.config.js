/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        campus: {
          night: '#090b14',
          indigo: '#12172b',
          amber: '#f6b756',
          gold: '#ffd98e',
          rose: '#f472b6',
          cream: '#fff7e6',
        },
      },
    },
  },
  plugins: [],
};
