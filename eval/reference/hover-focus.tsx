import { Link } from '@box-kite/react/components/semantics';

export default function PricingCard() {
  return (
    <Link
      props={{ href: '/pricing' }}
      p={6}
      b={1}
      borderRadius={2}
      hover={{ bgColor: 'gray-100' }}
      focusVisible={{ outline: 2, outlineColor: 'blue-500' }}
    >
      See pricing
    </Link>
  );
}
