import { Header, H1, P } from '@box-kite/react/components/semantics';

export default function ArticleHeader() {
  return (
    <Header>
      <H1 fontSize={32} fontWeight={700}>
        Release notes
      </H1>
      <P fontSize={14} lineHeight={24}>
        What changed this week.
      </P>
    </Header>
  );
}
