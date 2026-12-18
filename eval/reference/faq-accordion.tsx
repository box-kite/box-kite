import Accordion from '@box-kite/react/components/accordion';

const faq = [
  { id: 'shipping', question: 'How long does shipping take?', answer: 'Two to four working days.' },
  { id: 'returns', question: 'Can I return an item?', answer: 'Yes, within thirty days.' },
  { id: 'abroad', question: 'Do you ship abroad?', answer: 'We ship to every country in the EU.' },
];

export default function Faq() {
  return (
    <Accordion>
      {faq.map((item) => (
        <Accordion.Item key={item.id} value={item.id}>
          <Accordion.Trigger>{item.question}</Accordion.Trigger>
          <Accordion.Panel>{item.answer}</Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}
