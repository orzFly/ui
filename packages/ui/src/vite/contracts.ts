import type { ContractModule } from "../names/shape.ts";

/** A contract as its module exports it, and the package it is of. */
export interface ContractInput extends ContractModule {
  readonly package: string;
}
