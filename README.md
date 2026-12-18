# @Fiandriananaprime/nova_grpc

Shared protobuf contracts for NovaMarket inter-service gRPC communication.

## Contracts

| File | Package | Service | RPCs |
| --- | --- | --- | --- |
| `proto/category.proto` | `category` | `CategoryService` | `GetRelatedCategoryIds` |
| `proto/category-spec.proto` | `categoryspec` | `CategorySpecService` | `GetCategorySpecs` |
| `proto/data-export.proto` | `dataexport` | `DataExportService` | `GetDatasetPage` |
| `proto/product.proto` | `product` | `ProductService` | `GetProduct`, `GetProducts` |
| `proto/seller.proto` | `seller` | `SellerBusinessService` | `GetSellerBusinessDetails` |
| `proto/user-details.proto` | `userdetails` | `BuyerDetailsService`, `SellerDetailsService`, `DeliveryDetailsService` | `GetBuyerDetails`, `GetSellerDetails`, `VerifyStoreOwnership`, `GetDeliveryDetails` |

## Usage

Install the exact version used by every consumer:

```json
"@Fiandriananaprime/nova_grpc": "0.6.0"
```

Load a shared contract from TypeScript/Node:

```ts
import { createRequire } from "node:module";
import protoLoader from "@grpc/proto-loader";

const require = createRequire(import.meta.url);
const protoPath = require.resolve("@Fiandriananaprime/nova_grpc/proto/product.proto");
const definition = await protoLoader.load(protoPath, { defaults: true });
```

Java services must generate their classes from the same `.proto` definitions with
the Maven protobuf plugin. Do not maintain a divergent copy of a shared contract.

## Validation and compatibility

```bash
npm test              # validates every .proto file and checks breaking changes against proto-baseline.json
npm run proto:baseline # updates the baseline after an intentional contract change
```

The compatibility check fails when a package, service, RPC, message or field is
removed, or when an RPC signature or field number/type changes. Use `reserved`
field numbers for removed fields and keep new additions backward compatible.
