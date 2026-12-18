import Box from '@box-kite/react';
import Grid from '@box-kite/react/components/grid';

const features = [1, 2, 3, 4, 5, 6];

export default function FeatureGrid() {
  return (
    <Grid gridTemplateColumns={1} md={{ gridTemplateColumns: 3 }} gap={6}>
      {features.map((n) => (
        <Box key={n} p={4} b={1} borderRadius={2}>
          Feature {n}
        </Box>
      ))}
    </Grid>
  );
}
