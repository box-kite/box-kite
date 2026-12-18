import { P } from '@box-kite/react/components/semantics';

export default function ProductDescription() {
  return (
    <P overflow="hidden" css={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2 }}>
      A lightweight waterproof jacket with taped seams, a packable hood and two zipped pockets, made from recycled nylon and finished
      without fluorocarbons, so it keeps you dry on the hill and folds into its own pocket on the way home.
    </P>
  );
}
