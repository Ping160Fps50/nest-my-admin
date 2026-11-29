import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Module, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { AdminAction, AdminResource, AdminResourceBase, type AdminContext, type FormConfig } from '../src/index.js';
import { createTestApp } from './helpers/create-app.js';
import { TEST_DB } from './helpers/test-db.js';

@Entity('ari_product')
class Product {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 60 }) name: string;
  @Column({ default: false }) published: boolean;
}

@Entity('ari_variant')
class Variant {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 30 }) sku: string;
  @Column({ type: 'int', default: 0 }) sort: number;
  @Column({ type: 'int' }) productId: number;
  @ManyToOne(() => Product, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'productId' }) product: Product;
}

@AdminResource(Variant, { title: 'sku' })
class VariantAdmin extends AdminResourceBase<Variant> {}

@AdminResource(Product, { title: 'name' })
class ProductAdmin extends AdminResourceBase<Product> {
  override form: FormConfig = {
    layout: [{ fields: ['name', 'published'] }, { inline: VariantAdmin, display: 'table', order: 'sort', fields: ['sku'] }],
  };

  @AdminAction({ label: 'Publish' })
  async publish(product: Product, _input: unknown, ctx: AdminContext) {
    await ctx.manager!.getRepository(Product).update(product.id, { published: true });
  }
}

@Module({ providers: [ProductAdmin, VariantAdmin] })
class ProductsModule {}

let app: INestApplication;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await createTestApp({ imports: [ProductsModule], entities: [Product, Variant] });
});
afterAll(async () => {
  await app.close();
});

describe(`a record action answers the record as GET does (${TEST_DB})`, () => {
  test('with its inline rows, so a form that starts over from it still has every row', async () => {
    const created = (await http().post('/admin/api/resources/product').send({ name: 'Bed set', _inlines: { variant: { create: [{ _key: 'a', sku: 'P1' }, { _key: 'b', sku: 'P2' }] } } })).body;
    const read = (await http().get(`/admin/api/resources/product/${created._id}`)).body;
    expect(read._inlines.variant.rows.map((row: { sku: string }) => row.sku)).toEqual(['P1', 'P2']);

    const run = await http().post('/admin/api/resources/product/actions/publish').send({ ids: [created._id] });
    expect(run.status).toBe(200);
    expect(run.body.record.published).toBe(true);
    expect(run.body.record._inlines).toEqual(read._inlines);
  });
});
