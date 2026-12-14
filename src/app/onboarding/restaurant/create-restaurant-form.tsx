"use client";

import { useState, useTransition } from "react";
import { createRestaurantForCurrentUser } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { CITIES } from "@/lib/validation/auth";

export function CreateRestaurantForm() {
  const [restaurantName, setName] = useState("");
  const [city, setCity] = useState("Islamabad");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      noValidate
      className="mt-8 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createRestaurantForCurrentUser({ restaurantName, city });
          if (result && !result.ok) {
            setErrors(result.fieldErrors ?? {});
            setError(result.error);
          }
        });
      }}
    >
      <Field label="Restaurant name" htmlFor="restaurantName" error={errors.restaurantName}>
        <Input
          {...fieldAria("restaurantName", errors.restaurantName)}
          value={restaurantName}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Chai & Co."
          autoFocus
        />
      </Field>
      <Field label="City" htmlFor="city" error={errors.city}>
        <Select id="city" value={city} onValueChange={setCity} options={CITIES.map((c) => ({ value: c.value, label: c.value }))} />
      </Field>
      {error && !Object.keys(errors).length && <Notice>{error}</Notice>}
      <Button type="submit" size="lg" loading={pending} className="mt-2">
        Create restaurant
      </Button>
    </form>
  );
}
