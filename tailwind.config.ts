import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#38BDF8', // ciano (sky-400)
          dark:    '#0284C7',
          light:   '#7DD3FC',
        },
        secondary: {
          DEFAULT: '#1E293B',
          dark:    '#0F172A',
        },
        coalition:  '#34D399',
        opposition: '#F87171',
        gold:       '#FBBF24',

        surface: {
          DEFAULT: '#0B1220',
          card:    '#0B1220',
          border:  '#1B2A44',
          input:   '#101A2E',
        },
      },
      backgroundImage: {
        'gradient-primary': 'linear-gradient(135deg, #0F172A, #1E293B)',
        'gradient-header':  'linear-gradient(90deg, #0C4A6E, #0B1220)',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
  darkMode: 'class',
}

export default config