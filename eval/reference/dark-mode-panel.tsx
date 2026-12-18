import Box from '@box-kite/react';

export default function WelcomePanel() {
  return (
    <Box p={6} theme={{ light: { bgColor: 'white', color: 'gray-900' }, dark: { bgColor: 'slate-900', color: 'white' } }}>
      Welcome back
    </Box>
  );
}
