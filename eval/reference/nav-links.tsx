import Flex from '@box-kite/react/components/flex';
import { Link, Nav } from '@box-kite/react/components/semantics';

const links = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs', label: 'Docs' },
];

export default function SiteNav() {
  return (
    <Nav>
      <Flex gap={6}>
        {links.map((link) => (
          <Link key={link.href} props={{ href: link.href }}>
            {link.label}
          </Link>
        ))}
      </Flex>
    </Nav>
  );
}
