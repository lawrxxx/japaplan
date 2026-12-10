import { Info } from "lucide-react";
import { Alert } from "@/components/ui/alert";

export function Disclaimer({ children }: { children?: React.ReactNode }) {
  return (
    <Alert variant="info">
      <Info />
      <p>
        {children ??
          "This is informational, not an official immigration decision. JapaPlan does not issue visas or guarantee approval. Always confirm requirements on the official government website."}
      </p>
    </Alert>
  );
}
