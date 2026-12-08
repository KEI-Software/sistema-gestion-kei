import { EmptyState, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <EmptyState title="No encontramos lo que buscabas">
      <LinkButton href="/" variant="secondary">Volver al resumen</LinkButton>
    </EmptyState>
  );
}
