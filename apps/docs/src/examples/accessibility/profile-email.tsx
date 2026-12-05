import { PROFILE } from "@orz/fixtures/account.ts";
import { Button } from "@orz/ui/components/button";
import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { useRef, useState } from "react";
import { toast } from "sonner";

const check = (email: string) =>
  /^\S+@\S+\.\S+$/.test(email)
    ? undefined
    : "Enter an email address, like alice@example.com.";

export function ProfileEmail() {
  const [email, setEmail] = useState(PROFILE.email);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      noValidate
      className="grid max-w-sm gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const problem = check(email);
        setError(problem);
        if (problem) input.current?.focus();
        else toast.success("Profile saved");
      }}
    >
      <Field
        label="Email"
        description={error ? undefined : "Like name@example.com."}
        error={error}
      >
        <Input
          ref={input}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError(check(event.target.value));
          }}
        />
      </Field>
      <Button type="submit" className="justify-self-start">
        Save profile
      </Button>
    </form>
  );
}
