export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'src/api/**',
      'src/component/**',
      'src/theme/**',
      'src/iframe/**',
      'src/*.html',
    ],
  },
  {
    files: ['scripts/**/*.mjs', 'src/store/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
];
