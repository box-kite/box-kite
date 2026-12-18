import Box from '@box-kite/react';

export default function SavedNotice() {
  return (
    <Box p={4} transition="opacity" startingStyle={{ opacity: 0, translateY: 2 }}>
      Changes saved
    </Box>
  );
}
