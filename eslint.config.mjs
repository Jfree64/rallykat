import { dirname } from 'path'
import { fileURLToPath } from 'url'
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) })

const eslintConfig = [
  { ignores: ['.next/**', 'node_modules/**', 'cms/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // Pre-existing code that predates this config: report, but don't fail builds.
    files: [
      'app/components/Bracket/**',
      'app/components/MiniMap/**',
      'app/leaderboard/page.tsx',
      'app/map/page.tsx',
      'app/utils/romanize.ts',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      'react-hooks/rules-of-hooks': 'warn',
      'no-var': 'warn',
    },
  },
]

export default eslintConfig
