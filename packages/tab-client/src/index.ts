import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7",
  }
} as const


export interface Plan {
  active: boolean;
  /**
 * Amount charged each period, in the token's smallest unit.
 */
amount: i128;
  created_at: u64;
  id: u64;
  merchant: string;
  name: string;
  /**
 * Seconds between charges.
 */
period: u64;
  subscribers: u32;
  token: string;
  /**
 * Seconds before the first charge. Zero charges on subscribe.
 */
trial: u64;
}

export const Errors = {
  1: {message:"PlanNotFound"},
  2: {message:"SubNotFound"},
  3: {message:"InvalidAmount"},
  4: {message:"InvalidPeriod"},
  5: {message:"InvalidMaxPeriods"},
  6: {message:"NameTooLong"},
  7: {message:"PlanInactive"},
  8: {message:"NotActive"},
  9: {message:"NotDue"},
  10: {message:"NotAuthorized"},
  11: {message:"Overflow"},
  12: {message:"SelfSubscribe"},
  13: {message:"IndexFull"}
}

export enum Status {
  Active = 0,
  Cancelled = 1,
  Completed = 2,
}







export interface Subscription {
  created_at: u64;
  id: u64;
  max_periods: u32;
  /**
 * Earliest time (unix seconds) the next charge may happen.
 */
next_due: u64;
  periods_paid: u32;
  plan_id: u64;
  status: Status;
  subscriber: string;
  total_paid: i128;
}

export interface Client {
  /**
   * Construct and simulate a plan transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  plan: ({plan_id}: {plan_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Plan>>

  /**
   * Construct and simulate a cancel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Stop a subscription. The subscriber or the plan's merchant may cancel.
   * 
   * When the subscriber cancels, the unused part of the allowance is also
   * handed back. Either way the contract will never charge it again.
   */
  cancel: ({caller, sub_id}: {caller: string, sub_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a is_due transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * True when [`Tab::collect`] would succeed right now (ignoring the
   * subscriber's balance).
   */
  is_due: ({sub_id}: {sub_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a collect transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Charge one period if it is due. Anyone may call it; funds only ever move
   * from the subscriber to the plan's merchant. Returns the amount charged.
   */
  collect: ({sub_id}: {sub_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a subs_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  subs_of: ({subscriber}: {subscriber: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<u64>>>

  /**
   * Construct and simulate a plans_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  plans_of: ({merchant}: {merchant: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<u64>>>

  /**
   * Construct and simulate a sub_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  sub_count: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a subscribe transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Subscribe to a plan for at most `max_periods` charges.
   * 
   * Raises this contract's allowance on the subscriber's tokens by exactly
   * `amount * max_periods`. Unless the plan has a trial, the first period is
   * charged in the same transaction.
   */
  subscribe: ({subscriber, plan_id, max_periods}: {subscriber: string, plan_id: u64, max_periods: u32}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a plan_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  plan_count: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a create_plan transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Publish a plan. Returns its id.
   */
  create_plan: ({merchant, token, amount, period, trial, name}: {merchant: string, token: string, amount: i128, period: u64, trial: u64, name: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a subscription transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  subscription: ({sub_id}: {sub_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Subscription>>

  /**
   * Construct and simulate a renew_allowance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Refresh the allowance for what a subscription still has left, for example
   * after the token's allowance expired on a long-running plan.
   */
  renew_allowance: ({sub_id}: {sub_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a set_plan_active transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pause or resume a plan. While paused, nobody can subscribe and no charges go through.
   */
  set_plan_active: ({plan_id, active}: {plan_id: u64, active: boolean}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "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",
        "AAAAAAAAAM5TdG9wIGEgc3Vic2NyaXB0aW9uLiBUaGUgc3Vic2NyaWJlciBvciB0aGUgcGxhbidzIG1lcmNoYW50IG1heSBjYW5jZWwuCgpXaGVuIHRoZSBzdWJzY3JpYmVyIGNhbmNlbHMsIHRoZSB1bnVzZWQgcGFydCBvZiB0aGUgYWxsb3dhbmNlIGlzIGFsc28KaGFuZGVkIGJhY2suIEVpdGhlciB3YXkgdGhlIGNvbnRyYWN0IHdpbGwgbmV2ZXIgY2hhcmdlIGl0IGFnYWluLgAAAAAABmNhbmNlbAAAAAAAAgAAAAAAAAAGY2FsbGVyAAAAAAATAAAAAAAAAAZzdWJfaWQAAAAAAAYAAAAA",
        "AAAAAAAAAFdUcnVlIHdoZW4gW2BUYWI6OmNvbGxlY3RgXSB3b3VsZCBzdWNjZWVkIHJpZ2h0IG5vdyAoaWdub3JpbmcgdGhlCnN1YnNjcmliZXIncyBiYWxhbmNlKS4AAAAABmlzX2R1ZQAAAAAAAQAAAAAAAAAGc3ViX2lkAAAAAAAGAAAAAQAAAAE=",
        "AAAAAAAAAJBDaGFyZ2Ugb25lIHBlcmlvZCBpZiBpdCBpcyBkdWUuIEFueW9uZSBtYXkgY2FsbCBpdDsgZnVuZHMgb25seSBldmVyIG1vdmUKZnJvbSB0aGUgc3Vic2NyaWJlciB0byB0aGUgcGxhbidzIG1lcmNoYW50LiBSZXR1cm5zIHRoZSBhbW91bnQgY2hhcmdlZC4AAAAHY29sbGVjdAAAAAABAAAAAAAAAAZzdWJfaWQAAAAAAAYAAAABAAAACw==",
        "AAAAAAAAAAAAAAAHc3Vic19vZgAAAAABAAAAAAAAAApzdWJzY3JpYmVyAAAAAAATAAAAAQAAA+oAAAAG",
        "AAAAAAAAAAAAAAAIcGxhbnNfb2YAAAABAAAAAAAAAAhtZXJjaGFudAAAABMAAAABAAAD6gAAAAY=",
        "AAAAAAAAAAAAAAAJc3ViX2NvdW50AAAAAAAAAAAAAAEAAAAG",
        "AAAAAAAAAOhTdWJzY3JpYmUgdG8gYSBwbGFuIGZvciBhdCBtb3N0IGBtYXhfcGVyaW9kc2AgY2hhcmdlcy4KClJhaXNlcyB0aGlzIGNvbnRyYWN0J3MgYWxsb3dhbmNlIG9uIHRoZSBzdWJzY3JpYmVyJ3MgdG9rZW5zIGJ5IGV4YWN0bHkKYGFtb3VudCAqIG1heF9wZXJpb2RzYC4gVW5sZXNzIHRoZSBwbGFuIGhhcyBhIHRyaWFsLCB0aGUgZmlyc3QgcGVyaW9kIGlzCmNoYXJnZWQgaW4gdGhlIHNhbWUgdHJhbnNhY3Rpb24uAAAACXN1YnNjcmliZQAAAAAAAAMAAAAAAAAACnN1YnNjcmliZXIAAAAAABMAAAAAAAAAB3BsYW5faWQAAAAABgAAAAAAAAALbWF4X3BlcmlvZHMAAAAABAAAAAEAAAAG",
        "AAAAAAAAAAAAAAAKcGxhbl9jb3VudAAAAAAAAAAAAAEAAAAG",
        "AAAAAAAAAB9QdWJsaXNoIGEgcGxhbi4gUmV0dXJucyBpdHMgaWQuAAAAAAtjcmVhdGVfcGxhbgAAAAAGAAAAAAAAAAhtZXJjaGFudAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAZwZXJpb2QAAAAAAAYAAAAAAAAABXRyaWFsAAAAAAAABgAAAAAAAAAEbmFtZQAAABAAAAABAAAABg==",
        "AAAAAAAAAAAAAAAMc3Vic2NyaXB0aW9uAAAAAQAAAAAAAAAGc3ViX2lkAAAAAAAGAAAAAQAAB9AAAAAMU3Vic2NyaXB0aW9u",
        "AAAAAAAAAIVSZWZyZXNoIHRoZSBhbGxvd2FuY2UgZm9yIHdoYXQgYSBzdWJzY3JpcHRpb24gc3RpbGwgaGFzIGxlZnQsIGZvciBleGFtcGxlCmFmdGVyIHRoZSB0b2tlbidzIGFsbG93YW5jZSBleHBpcmVkIG9uIGEgbG9uZy1ydW5uaW5nIHBsYW4uAAAAAAAAD3JlbmV3X2FsbG93YW5jZQAAAAABAAAAAAAAAAZzdWJfaWQAAAAAAAYAAAAA",
        "AAAAAAAAAFVQYXVzZSBvciByZXN1bWUgYSBwbGFuLiBXaGlsZSBwYXVzZWQsIG5vYm9keSBjYW4gc3Vic2NyaWJlIGFuZCBubyBjaGFyZ2VzIGdvIHRocm91Z2guAAAAAAAAD3NldF9wbGFuX2FjdGl2ZQAAAAACAAAAAAAAAAdwbGFuX2lkAAAAAAYAAAAAAAAABmFjdGl2ZQAAAAAAAQAAAAA=" ]),
      options
    )
  }
  public readonly fromJSON = {
    plan: this.txFromJSON<Plan>,
        cancel: this.txFromJSON<null>,
        is_due: this.txFromJSON<boolean>,
        collect: this.txFromJSON<i128>,
        subs_of: this.txFromJSON<Array<u64>>,
        plans_of: this.txFromJSON<Array<u64>>,
        sub_count: this.txFromJSON<u64>,
        subscribe: this.txFromJSON<u64>,
        plan_count: this.txFromJSON<u64>,
        create_plan: this.txFromJSON<u64>,
        subscription: this.txFromJSON<Subscription>,
        renew_allowance: this.txFromJSON<null>,
        set_plan_active: this.txFromJSON<null>
  }
}