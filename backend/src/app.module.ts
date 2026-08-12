import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { AcceptLanguageResolver, I18nModule, QueryResolver } from 'nestjs-i18n';
import * as path from 'path';
import { AppConfigModule } from './config/app-config.module';
import { LoggerModule } from './common/logger/logger.module';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './infrastructure/cache/redis.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { MailModule } from './infrastructure/mail/mail.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { ProfileModule } from './modules/profile/profile.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ProductsModule } from './modules/products/products.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { CartModule } from './modules/cart/cart.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { OrdersModule } from './modules/orders/orders.module';
import { HealthModule } from './modules/health/health.module';
import { I18nConfig, RedisConfig } from './config/configuration';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule,
    /**
     * Ch20-B198 — UI/system translation vs content translation.
     *
     * This module wires only *UI/system* translations: static strings for
     * error messages, validation messages and other hardcoded backend copy,
     * sourced from the JSON resource files under src/i18n/{locale}/*.json.
     * *Content* translations (per-locale Category/Product name & description,
     * etc.) are a deliberately separate concern — a future PostgreSQL
     * translation-table layer, not built here and not touched by this module.
     *
     * | Loại      | Ví dụ                       | Nguồn                     | Ai chỉnh sửa            | Cache                   | Fallback                                  |
     * |-----------|------------------------------|----------------------------|--------------------------|--------------------------|--------------------------------------------|
     * | UI/system | "Không tìm thấy sản phẩm"    | src/i18n/{locale}/*.json  | Dev (qua PR/code review) | In-memory mỗi process    | I18N_FALLBACK_LANGUAGE (config, xem dưới) |
     * | Content   | Tên/mô tả danh mục, sản phẩm | Bảng dịch trong PostgreSQL | Nhân viên (qua admin UI) | Theo bản ghi trong DB    | Ngôn ngữ gốc của bản ghi (thiết kế sau)   |
     *
     * fallbackLanguage/resolvers below come from validated env config
     * (I18N_FALLBACK_LANGUAGE, I18N_SUPPORTED_LANGUAGES — see
     * src/config/{env.validation,configuration}.ts). Resolver order is
     * query `?lang=` first, then `Accept-Language` header, then fallback.
     */
    I18nModule.forRootAsync({
      // `resolvers` MUST live here at the top level, not inside
      // `useFactory`'s return value: nestjs-i18n's forRootAsync() reads
      // `options.resolvers` synchronously to build DI providers before the
      // async factory ever runs. Putting it inside the factory silently
      // registers zero resolvers (logs "No resolvers provided") and locale
      // negotiation (query `?lang=` / Accept-Language) never works.
      resolvers: [
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
      ],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const i18nConfig = configService.get<I18nConfig>('i18n');
        return {
          fallbackLanguage: i18nConfig?.fallbackLanguage ?? 'vi',
          loaderOptions: {
            path: path.join(__dirname, '/i18n/'),
            watch: true,
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redisConfig = configService.get<RedisConfig>('redis');
        return {
          throttlers: [{ ttl: 60_000, limit: 60 }],
          storage: new ThrottlerStorageRedisService({
            host: redisConfig?.host,
            port: redisConfig?.port,
            password: redisConfig?.password,
          }),
        };
      },
    }),
    DatabaseModule,
    RedisModule,
    QueueModule,
    MailModule,
    StorageModule,
    UsersModule,
    AuthModule,
    AddressesModule,
    ProfileModule,
    CategoriesModule,
    ProductsModule,
    CouponsModule,
    CartModule,
    PaymentsModule,
    CheckoutModule,
    OrdersModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
