// GERADO por scripts/gen-fields.ts — não edite à mão.
// Atributos de formulário derivados dos schemas Zod de server/src/actions.ts.
export const FIELDS = {
  "submitProductReview": {
    "slug": {
      "name": "slug",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    },
    "name": {
      "name": "name",
      "minLength": 2,
      "required": true,
      "maxLength": 60
    },
    "rating": {
      "name": "rating",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1,
      "max": 5
    },
    "body": {
      "name": "body",
      "minLength": 5,
      "required": true,
      "maxLength": 1000
    }
  },
  "listPendingProductReviews": {
    "pin": {
      "name": "pin",
      "maxLength": 40
    }
  },
  "moderateProductReview": {
    "pin": {
      "name": "pin",
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "maxLength": 80
    },
    "approve": {
      "name": "approve"
    }
  },
  "getStore": {
    "refCode": {
      "name": "refCode",
      "maxLength": 40
    }
  },
  "getCheckoutAffiliate": {
    "code": {
      "name": "code",
      "maxLength": 40
    },
    "productSlug": {
      "name": "productSlug",
      "maxLength": 80
    }
  },
  "applyCoupon": {
    "code": {
      "name": "code",
      "minLength": 1,
      "required": true,
      "maxLength": 30
    },
    "productSlug": {
      "name": "productSlug",
      "maxLength": 80
    },
    "affiliateCode": {
      "name": "affiliateCode",
      "maxLength": 40
    }
  },
  "createOrder": {
    "customerName": {
      "name": "customerName",
      "minLength": 3,
      "required": true,
      "maxLength": 120
    },
    "email": {
      "name": "email",
      "maxLength": 160,
      "type": "email",
      "required": true
    },
    "cpf": {
      "name": "cpf",
      "maxLength": 18
    },
    "phone": {
      "name": "phone",
      "minLength": 10,
      "required": true,
      "maxLength": 20
    },
    "cep": {
      "name": "cep",
      "minLength": 2,
      "required": true,
      "maxLength": 20
    },
    "street": {
      "name": "street",
      "minLength": 2,
      "required": true,
      "maxLength": 200
    },
    "number": {
      "name": "number",
      "minLength": 1,
      "required": true,
      "maxLength": 20
    },
    "complement": {
      "name": "complement",
      "maxLength": 120
    },
    "neighborhood": {
      "name": "neighborhood",
      "maxLength": 120
    },
    "city": {
      "name": "city",
      "minLength": 2,
      "required": true,
      "maxLength": 120
    },
    "uf": {
      "name": "uf",
      "minLength": 1,
      "required": true,
      "maxLength": 60
    },
    "quantity": {
      "name": "quantity",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1,
      "max": 20
    },
    "shippingId": {
      "name": "shippingId",
      "minLength": 1,
      "required": true,
      "maxLength": 30
    },
    "couponCode": {
      "name": "couponCode",
      "maxLength": 30
    },
    "paymentMethod": {
      "name": "paymentMethod"
    },
    "paymentParts": {
      "method": {
        "name": "method"
      },
      "amountCents": {
        "name": "amountCents",
        "type": "number",
        "step": 1,
        "min": 100,
        "max": 100000000
      }
    },
    "cardPayments": {
      "partIndex": {
        "name": "partIndex",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1
      },
      "token": {
        "name": "token",
        "minLength": 10,
        "maxLength": 120
      },
      "installments": {
        "name": "installments",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 12
      },
      "paymentMethodId": {
        "name": "paymentMethodId",
        "minLength": 2,
        "maxLength": 30
      },
      "holderName": {
        "name": "holderName",
        "maxLength": 80
      }
    },
    "affiliateCode": {
      "name": "affiliateCode",
      "maxLength": 40
    },
    "orderBump": {
      "name": "orderBump"
    },
    "orderBumpSlugs": {
      "name": "orderBumpSlugs",
      "minLength": 1,
      "maxLength": 80
    },
    "productSlug": {
      "name": "productSlug",
      "maxLength": 80
    },
    "variations": {
      "name": {
        "name": "name",
        "minLength": 1,
        "maxLength": 80
      },
      "option": {
        "name": "option",
        "minLength": 1,
        "maxLength": 80
      }
    },
    "market": {
      "name": "market"
    },
    "locale": {
      "name": "locale"
    },
    "currency": {
      "name": "currency"
    },
    "customerIp": {
      "name": "customerIp",
      "maxLength": 60
    },
    "contactConsent": {
      "name": "contactConsent"
    },
    "attribution": {
      "utmSource": {
        "name": "utmSource",
        "maxLength": 200
      },
      "utmMedium": {
        "name": "utmMedium",
        "maxLength": 200
      },
      "utmCampaign": {
        "name": "utmCampaign",
        "maxLength": 200
      },
      "utmContent": {
        "name": "utmContent",
        "maxLength": 200
      },
      "utmTerm": {
        "name": "utmTerm",
        "maxLength": 200
      },
      "referrer": {
        "name": "referrer",
        "maxLength": 500
      },
      "landingPage": {
        "name": "landingPage",
        "maxLength": 300
      },
      "clickId": {
        "name": "clickId",
        "maxLength": 200
      }
    }
  },
  "lookupOrder": {
    "query": {
      "name": "query",
      "minLength": 3,
      "required": true,
      "maxLength": 160
    }
  },
  "getOrder": {
    "code": {
      "name": "code",
      "minLength": 3,
      "required": true,
      "maxLength": 40
    }
  },
  "capturePayPalOrder": {
    "code": {
      "name": "code",
      "minLength": 3,
      "required": true,
      "maxLength": 40
    }
  },
  "retryPayPalPayment": {
    "code": {
      "name": "code",
      "minLength": 3,
      "required": true,
      "maxLength": 40
    }
  },
  "adminLogin": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testMercadoPagoConnection": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testPayPalConnection": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testStripeConnection": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testAppmaxConnection": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testPagarmeConnection": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "importCjReviews": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testOrderEmail": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "adminRemarketingReport": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "testRemarketingEmail": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "flow": {
      "name": "flow"
    },
    "locale": {
      "name": "locale"
    }
  },
  "runRemarketingNow": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "unsubscribeEmail": {
    "token": {
      "name": "token",
      "minLength": 10,
      "required": true,
      "maxLength": 80
    }
  },
  "updateSettings": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "settings": {
      "productTitle": {
        "name": "productTitle",
        "minLength": 1,
        "required": true,
        "maxLength": 200
      },
      "productSubtitle": {
        "name": "productSubtitle",
        "maxLength": 300
      },
      "productTitleEn": {
        "name": "productTitleEn",
        "maxLength": 200
      },
      "productSubtitleEn": {
        "name": "productSubtitleEn",
        "maxLength": 300
      },
      "productTitleEs": {
        "name": "productTitleEs",
        "maxLength": 200
      },
      "productSubtitleEs": {
        "name": "productSubtitleEs",
        "maxLength": 300
      },
      "priceCents": {
        "name": "priceCents",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 0,
        "max": 100000000
      },
      "compareAtCents": {
        "name": "compareAtCents",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 0,
        "max": 100000000
      },
      "pixDiscountPercent": {
        "name": "pixDiscountPercent",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 0,
        "max": 90
      },
      "photos": {
        "name": "photos",
        "maxLength": 2000
      },
      "beforeUrl": {
        "name": "beforeUrl",
        "maxLength": 2000
      },
      "afterUrl": {
        "name": "afterUrl",
        "maxLength": 2000
      },
      "descriptionBlocks": {
        "type": {
          "name": "type"
        },
        "content": {
          "name": "content",
          "maxLength": 4000
        }
      },
      "descriptionBlocksEn": {
        "type": {
          "name": "type"
        },
        "content": {
          "name": "content",
          "maxLength": 4000
        }
      },
      "descriptionBlocksEs": {
        "type": {
          "name": "type"
        },
        "content": {
          "name": "content",
          "maxLength": 4000
        }
      },
      "countdownMinutes": {
        "name": "countdownMinutes",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 1,
        "max": 240
      },
      "stockLeft": {
        "name": "stockLeft",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 0,
        "max": 100000
      },
      "coupons": {
        "code": {
          "name": "code",
          "minLength": 1,
          "maxLength": 30
        },
        "percent": {
          "name": "percent",
          "type": "number",
          "step": 1,
          "min": 1,
          "max": 90
        },
        "active": {
          "name": "active"
        },
        "productSlug": {
          "name": "productSlug",
          "maxLength": 80
        },
        "affiliateCode": {
          "name": "affiliateCode",
          "maxLength": 40
        }
      },
      "quantityTiers": {
        "minQty": {
          "name": "minQty",
          "type": "number",
          "step": 1,
          "min": 1,
          "max": 99
        },
        "percent": {
          "name": "percent",
          "type": "number",
          "step": 1,
          "min": 0,
          "max": 90
        }
      },
      "adPixels": {
        "metaPixelId": {
          "name": "metaPixelId",
          "maxLength": 30
        },
        "googleAdsId": {
          "name": "googleAdsId",
          "maxLength": 30
        },
        "tiktokPixelId": {
          "name": "tiktokPixelId",
          "maxLength": 30
        }
      },
      "orderBump": {
        "enabled": {
          "name": "enabled"
        },
        "title": {
          "name": "title",
          "maxLength": 120
        },
        "titleEn": {
          "name": "titleEn",
          "maxLength": 120
        },
        "titleEs": {
          "name": "titleEs",
          "maxLength": 120
        },
        "description": {
          "name": "description",
          "maxLength": 300
        },
        "descriptionEn": {
          "name": "descriptionEn",
          "maxLength": 300
        },
        "descriptionEs": {
          "name": "descriptionEs",
          "maxLength": 300
        },
        "priceCents": {
          "name": "priceCents",
          "type": "number",
          "step": 1,
          "min": 0,
          "max": 100000000
        },
        "imageUrl": {
          "name": "imageUrl",
          "maxLength": 2000
        },
        "carouselEnabled": {
          "name": "carouselEnabled"
        },
        "productSlugs": {
          "name": "productSlugs",
          "minLength": 1,
          "maxLength": 80
        }
      },
      "storeCategories": {
        "slug": {
          "name": "slug",
          "minLength": 1,
          "maxLength": 60
        },
        "namePt": {
          "name": "namePt",
          "minLength": 1,
          "maxLength": 80
        },
        "nameEn": {
          "name": "nameEn",
          "minLength": 1,
          "maxLength": 80
        },
        "nameEs": {
          "name": "nameEs",
          "minLength": 1,
          "maxLength": 80
        },
        "icon": {
          "name": "icon",
          "maxLength": 40
        },
        "imageUrl": {
          "name": "imageUrl",
          "maxLength": 2000
        },
        "sortOrder": {
          "name": "sortOrder",
          "type": "number",
          "step": 1,
          "min": 0,
          "max": 999
        },
        "enabled": {
          "name": "enabled"
        }
      },
      "offer": {
        "topBarEnabled": {
          "name": "topBarEnabled"
        },
        "showMarquee": {
          "name": "showMarquee"
        },
        "showOfferBar": {
          "name": "showOfferBar"
        },
        "namePt": {
          "name": "namePt",
          "maxLength": 120
        },
        "nameEn": {
          "name": "nameEn",
          "maxLength": 120
        },
        "nameEs": {
          "name": "nameEs",
          "maxLength": 120
        },
        "subtitlePt": {
          "name": "subtitlePt",
          "maxLength": 200
        },
        "subtitleEn": {
          "name": "subtitleEn",
          "maxLength": 200
        },
        "subtitleEs": {
          "name": "subtitleEs",
          "maxLength": 200
        },
        "marqueePt": {
          "name": "marqueePt",
          "maxLength": 120
        },
        "marqueeEn": {
          "name": "marqueeEn",
          "maxLength": 120
        },
        "marqueeEs": {
          "name": "marqueeEs",
          "maxLength": 120
        },
        "countdownMode": {
          "name": "countdownMode"
        },
        "countdownEndsAt": {
          "name": "countdownEndsAt",
          "maxLength": 40
        }
      },
      "buttons": {
        "buyNowPt": {
          "name": "buyNowPt",
          "maxLength": 40
        },
        "buyNowEn": {
          "name": "buyNowEn",
          "maxLength": 40
        },
        "buyNowEs": {
          "name": "buyNowEs",
          "maxLength": 40
        },
        "addToBagPt": {
          "name": "addToBagPt",
          "maxLength": 40
        },
        "addToBagEn": {
          "name": "addToBagEn",
          "maxLength": 40
        },
        "addToBagEs": {
          "name": "addToBagEs",
          "maxLength": 40
        },
        "color": {
          "name": "color",
          "maxLength": 7
        }
      },
      "banners": {
        "enabled": {
          "name": "enabled"
        },
        "manualTheme": {
          "name": "manualTheme",
          "maxLength": 30
        },
        "overrides": {
          "name": "overrides"
        }
      },
      "withdrawalMinCents": {
        "name": "withdrawalMinCents",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 100000000
      },
      "withdrawalNote": {
        "name": "withdrawalNote",
        "maxLength": 300
      },
      "shippingOptions": {
        "id": {
          "name": "id",
          "minLength": 1,
          "maxLength": 30
        },
        "name": {
          "name": "name",
          "minLength": 1,
          "maxLength": 80
        },
        "priceCents": {
          "name": "priceCents",
          "type": "number",
          "step": 1,
          "min": 0,
          "max": 100000
        },
        "eta": {
          "name": "eta",
          "minLength": 1,
          "maxLength": 80
        }
      },
      "intlShippingCents": {
        "name": "intlShippingCents",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 100000000
      },
      "brushIntlShippingIncluded": {
        "name": "brushIntlShippingIncluded"
      },
      "whatsapp": {
        "name": "whatsapp",
        "maxLength": 30
      },
      "locale": {
        "name": "locale",
        "maxLength": 10
      },
      "currency": {
        "name": "currency",
        "maxLength": 5
      },
      "defaultLocale": {
        "name": "defaultLocale"
      },
      "footerCnpj": {
        "name": "footerCnpj",
        "maxLength": 30
      },
      "footerAddress": {
        "name": "footerAddress",
        "maxLength": 160
      },
      "footerShowReclameAqui": {
        "name": "footerShowReclameAqui"
      },
      "footerShowGoogleSafe": {
        "name": "footerShowGoogleSafe"
      },
      "footerShowNorton": {
        "name": "footerShowNorton"
      },
      "showStoryBubble": {
        "name": "showStoryBubble"
      },
      "showWelcomePopup": {
        "name": "showWelcomePopup"
      },
      "signupCouponPercent": {
        "name": "signupCouponPercent",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 90
      },
      "welcomePopupDelaySeconds": {
        "name": "welcomePopupDelaySeconds",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 120
      },
      "appCouponEnabled": {
        "name": "appCouponEnabled"
      },
      "appCouponPercent": {
        "name": "appCouponPercent",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 90
      },
      "checkoutExitOfferEnabled": {
        "name": "checkoutExitOfferEnabled"
      },
      "usdRate": {
        "name": "usdRate",
        "type": "number",
        "step": "any",
        "required": true,
        "min": 0.5,
        "max": 100
      },
      "eurPerUsd": {
        "name": "eurPerUsd",
        "type": "number",
        "step": "any",
        "min": 0.1,
        "max": 10
      },
      "feePercent": {
        "name": "feePercent",
        "type": "number",
        "step": "any",
        "min": 0,
        "max": 90
      },
      "paypalEnvMigrated": {
        "name": "paypalEnvMigrated"
      },
      "bulkCatalogSeedVersion": {
        "name": "bulkCatalogSeedVersion",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1000
      },
      "cjCatalogSeedVersion": {
        "name": "cjCatalogSeedVersion",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1000
      },
      "cjSeasonalSeedVersion": {
        "name": "cjSeasonalSeedVersion",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1000
      },
      "cjNewSeedVersion": {
        "name": "cjNewSeedVersion",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1000
      },
      "cjWarehouseSeedVersion": {
        "name": "cjWarehouseSeedVersion",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 1000
      },
      "cjReviewsLastAutoImportAt": {
        "name": "cjReviewsLastAutoImportAt",
        "type": "number",
        "step": 1,
        "min": 0
      },
      "offerCountdown30Migrated": {
        "name": "offerCountdown30Migrated"
      },
      "affiliateCommission30Migrated": {
        "name": "affiliateCommission30Migrated"
      },
      "brushPrice12990Migrated20261230": {
        "name": "brushPrice12990Migrated20261230"
      },
      "whatsappTemplates": {
        "id": {
          "name": "id",
          "minLength": 1,
          "maxLength": 60
        },
        "title": {
          "name": "title",
          "minLength": 1,
          "maxLength": 80
        },
        "body": {
          "name": "body",
          "minLength": 1,
          "maxLength": 2000
        }
      },
      "whatsappWelcomeMessage": {
        "name": "whatsappWelcomeMessage",
        "maxLength": 500
      },
      "affiliateCustomerAccessEnabled": {
        "name": "affiliateCustomerAccessEnabled"
      },
      "affiliateCustomerMsgPending": {
        "name": "affiliateCustomerMsgPending",
        "maxLength": 600
      },
      "affiliateCustomerMsgLead": {
        "name": "affiliateCustomerMsgLead",
        "maxLength": 600
      },
      "emailRemarketing": {
        "enabled": {
          "name": "enabled"
        },
        "maxPerCustomer30Days": {
          "name": "maxPerCustomer30Days",
          "type": "number",
          "step": 1,
          "min": 1,
          "max": 30
        },
        "minDaysBetween": {
          "name": "minDaysBetween",
          "type": "number",
          "step": 1,
          "min": 0,
          "max": 90
        },
        "batchSize": {
          "name": "batchSize",
          "type": "number",
          "step": 1,
          "min": 1,
          "max": 200
        },
        "flows": {
          "pending": {
            "enabled": {
              "name": "enabled"
            },
            "delayHours": {
              "name": "delayHours",
              "type": "number",
              "step": 1,
              "min": 0,
              "max": 8760
            },
            "subjectPt": {
              "name": "subjectPt",
              "maxLength": 200
            },
            "subjectEn": {
              "name": "subjectEn",
              "maxLength": 200
            },
            "subjectEs": {
              "name": "subjectEs",
              "maxLength": 200
            },
            "bodyPt": {
              "name": "bodyPt",
              "maxLength": 4000
            },
            "bodyEn": {
              "name": "bodyEn",
              "maxLength": 4000
            },
            "bodyEs": {
              "name": "bodyEs",
              "maxLength": 4000
            }
          },
          "welcome": {
            "enabled": {
              "name": "enabled"
            },
            "delayHours": {
              "name": "delayHours",
              "type": "number",
              "step": 1,
              "min": 0,
              "max": 8760
            },
            "subjectPt": {
              "name": "subjectPt",
              "maxLength": 200
            },
            "subjectEn": {
              "name": "subjectEn",
              "maxLength": 200
            },
            "subjectEs": {
              "name": "subjectEs",
              "maxLength": 200
            },
            "bodyPt": {
              "name": "bodyPt",
              "maxLength": 4000
            },
            "bodyEn": {
              "name": "bodyEn",
              "maxLength": 4000
            },
            "bodyEs": {
              "name": "bodyEs",
              "maxLength": 4000
            }
          },
          "couponReminder": {
            "enabled": {
              "name": "enabled"
            },
            "delayHours": {
              "name": "delayHours",
              "type": "number",
              "step": 1,
              "min": 0,
              "max": 8760
            },
            "subjectPt": {
              "name": "subjectPt",
              "maxLength": 200
            },
            "subjectEn": {
              "name": "subjectEn",
              "maxLength": 200
            },
            "subjectEs": {
              "name": "subjectEs",
              "maxLength": 200
            },
            "bodyPt": {
              "name": "bodyPt",
              "maxLength": 4000
            },
            "bodyEn": {
              "name": "bodyEn",
              "maxLength": 4000
            },
            "bodyEs": {
              "name": "bodyEs",
              "maxLength": 4000
            }
          },
          "postPurchase": {
            "enabled": {
              "name": "enabled"
            },
            "delayHours": {
              "name": "delayHours",
              "type": "number",
              "step": 1,
              "min": 0,
              "max": 8760
            },
            "subjectPt": {
              "name": "subjectPt",
              "maxLength": 200
            },
            "subjectEn": {
              "name": "subjectEn",
              "maxLength": 200
            },
            "subjectEs": {
              "name": "subjectEs",
              "maxLength": 200
            },
            "bodyPt": {
              "name": "bodyPt",
              "maxLength": 4000
            },
            "bodyEn": {
              "name": "bodyEn",
              "maxLength": 4000
            },
            "bodyEs": {
              "name": "bodyEs",
              "maxLength": 4000
            }
          },
          "winback": {
            "enabled": {
              "name": "enabled"
            },
            "delayHours": {
              "name": "delayHours",
              "type": "number",
              "step": 1,
              "min": 0,
              "max": 8760
            },
            "subjectPt": {
              "name": "subjectPt",
              "maxLength": 200
            },
            "subjectEn": {
              "name": "subjectEn",
              "maxLength": 200
            },
            "subjectEs": {
              "name": "subjectEs",
              "maxLength": 200
            },
            "bodyPt": {
              "name": "bodyPt",
              "maxLength": 4000
            },
            "bodyEn": {
              "name": "bodyEn",
              "maxLength": 4000
            },
            "bodyEs": {
              "name": "bodyEs",
              "maxLength": 4000
            }
          }
        }
      },
      "mpPublicKey": {
        "name": "mpPublicKey",
        "maxLength": 300
      },
      "mpAccessToken": {
        "name": "mpAccessToken",
        "maxLength": 500
      },
      "paypalClientId": {
        "name": "paypalClientId",
        "maxLength": 300
      },
      "paypalSecret": {
        "name": "paypalSecret",
        "maxLength": 500
      },
      "paypalEnv": {
        "name": "paypalEnv"
      },
      "suppliers": {
        "aliexpress": {
          "enabled": {
            "name": "enabled"
          },
          "apiKey": {
            "name": "apiKey",
            "maxLength": 500
          },
          "apiSecret": {
            "name": "apiSecret",
            "maxLength": 500
          },
          "storeId": {
            "name": "storeId",
            "maxLength": 200
          }
        },
        "cj": {
          "enabled": {
            "name": "enabled"
          },
          "apiKey": {
            "name": "apiKey",
            "maxLength": 500
          },
          "apiSecret": {
            "name": "apiSecret",
            "maxLength": 500
          },
          "storeId": {
            "name": "storeId",
            "maxLength": 200
          }
        },
        "dropi": {
          "enabled": {
            "name": "enabled"
          },
          "apiKey": {
            "name": "apiKey",
            "maxLength": 500
          },
          "apiSecret": {
            "name": "apiSecret",
            "maxLength": 500
          },
          "storeId": {
            "name": "storeId",
            "maxLength": 200
          }
        }
      },
      "defaultCommissionPercent": {
        "name": "defaultCommissionPercent",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 0,
        "max": 90
      },
      "emailEnabled": {
        "name": "emailEnabled"
      },
      "emailFrom": {
        "name": "emailFrom",
        "maxLength": 160
      },
      "emailSmtpHost": {
        "name": "emailSmtpHost",
        "maxLength": 200
      },
      "emailSmtpPort": {
        "name": "emailSmtpPort",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 1,
        "max": 65535
      },
      "emailSmtpUser": {
        "name": "emailSmtpUser",
        "maxLength": 200
      },
      "emailSmtpPass": {
        "name": "emailSmtpPass",
        "maxLength": 500
      },
      "brGateway": {
        "name": "brGateway"
      },
      "pagarmeEnabled": {
        "name": "pagarmeEnabled"
      },
      "pagarmeEnv": {
        "name": "pagarmeEnv"
      },
      "pagarmeSecretKey": {
        "name": "pagarmeSecretKey",
        "maxLength": 500
      },
      "pagarmePublicKey": {
        "name": "pagarmePublicKey",
        "maxLength": 300
      },
      "pagarmeStatementDescriptor": {
        "name": "pagarmeStatementDescriptor",
        "maxLength": 60
      },
      "pagarmeMaxInstallments": {
        "name": "pagarmeMaxInstallments",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 1,
        "max": 12
      },
      "pagarmeWebhookToken": {
        "name": "pagarmeWebhookToken",
        "maxLength": 120
      },
      "appmaxEnabled": {
        "name": "appmaxEnabled"
      },
      "appmaxEnv": {
        "name": "appmaxEnv"
      },
      "appmaxClientId": {
        "name": "appmaxClientId",
        "maxLength": 300
      },
      "appmaxClientSecret": {
        "name": "appmaxClientSecret",
        "maxLength": 500
      },
      "appmaxExternalId": {
        "name": "appmaxExternalId",
        "maxLength": 300
      },
      "appmaxStoreName": {
        "name": "appmaxStoreName",
        "maxLength": 60
      },
      "appmaxMaxInstallments": {
        "name": "appmaxMaxInstallments",
        "type": "number",
        "step": 1,
        "required": true,
        "min": 1,
        "max": 12
      },
      "appmaxWebhookToken": {
        "name": "appmaxWebhookToken",
        "maxLength": 120
      },
      "stripeEnabled": {
        "name": "stripeEnabled"
      },
      "stripeEnv": {
        "name": "stripeEnv"
      },
      "stripePublishableKey": {
        "name": "stripePublishableKey",
        "maxLength": 300
      },
      "stripeSecretKey": {
        "name": "stripeSecretKey",
        "maxLength": 500
      },
      "stripeWebhookSecret": {
        "name": "stripeWebhookSecret",
        "maxLength": 500
      },
      "stripeStatementDescriptor": {
        "name": "stripeStatementDescriptor",
        "maxLength": 60
      },
      "newPin": {
        "name": "newPin",
        "maxLength": 40
      }
    }
  },
  "uploadAdminImage": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "dataBase64": {
      "name": "dataBase64",
      "minLength": 10,
      "required": true,
      "maxLength": 14000000
    },
    "mimeType": {
      "name": "mimeType"
    }
  },
  "uploadAdminVideo": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "dataBase64": {
      "name": "dataBase64",
      "minLength": 10,
      "required": true,
      "maxLength": 42000000
    },
    "mimeType": {
      "name": "mimeType"
    }
  },
  "uploadAffiliateImage": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "dataBase64": {
      "name": "dataBase64",
      "minLength": 10,
      "required": true,
      "maxLength": 14000000
    },
    "mimeType": {
      "name": "mimeType"
    }
  },
  "uploadAffiliateVideo": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "dataBase64": {
      "name": "dataBase64",
      "minLength": 10,
      "required": true,
      "maxLength": 42000000
    },
    "mimeType": {
      "name": "mimeType"
    }
  },
  "upsertReview": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "min": 1
    },
    "name": {
      "name": "name",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    },
    "rating": {
      "name": "rating",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1,
      "max": 5
    },
    "title": {
      "name": "title",
      "maxLength": 120
    },
    "body": {
      "name": "body",
      "minLength": 1,
      "required": true,
      "maxLength": 2000
    },
    "titleEn": {
      "name": "titleEn",
      "maxLength": 160
    },
    "bodyEn": {
      "name": "bodyEn",
      "maxLength": 2500
    },
    "titleEs": {
      "name": "titleEs",
      "maxLength": 160
    },
    "bodyEs": {
      "name": "bodyEs",
      "maxLength": 2500
    },
    "photoUrl": {
      "name": "photoUrl",
      "maxLength": 2000
    },
    "videoUrl": {
      "name": "videoUrl",
      "maxLength": 2000
    },
    "verified": {
      "name": "verified"
    },
    "createdAt": {
      "name": "createdAt",
      "maxLength": 40
    }
  },
  "deleteReview": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    }
  },
  "getPushStatus": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000
    }
  },
  "subscribePush": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "p256dh": {
      "name": "p256dh",
      "minLength": 10,
      "required": true,
      "maxLength": 300
    },
    "auth": {
      "name": "auth",
      "minLength": 5,
      "required": true,
      "maxLength": 100
    },
    "userAgent": {
      "name": "userAgent",
      "maxLength": 300
    }
  },
  "unsubscribePush": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    }
  },
  "renewPushSubscription": {
    "oldEndpoint": {
      "name": "oldEndpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "p256dh": {
      "name": "p256dh",
      "minLength": 10,
      "required": true,
      "maxLength": 300
    },
    "auth": {
      "name": "auth",
      "minLength": 5,
      "required": true,
      "maxLength": 100
    }
  },
  "sendTestPush": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "getAffiliatePushStatus": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000
    }
  },
  "subscribeAffiliatePush": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "p256dh": {
      "name": "p256dh",
      "minLength": 10,
      "required": true,
      "maxLength": 300
    },
    "auth": {
      "name": "auth",
      "minLength": 5,
      "required": true,
      "maxLength": 100
    },
    "userAgent": {
      "name": "userAgent",
      "maxLength": 300
    }
  },
  "unsubscribeAffiliatePush": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "endpoint": {
      "name": "endpoint",
      "maxLength": 2000,
      "type": "url",
      "required": true
    }
  },
  "sendAffiliateTestPush": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    }
  },
  "listOrders": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "updateOrderStatus": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "orderId": {
      "name": "orderId",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "status": {
      "name": "status"
    },
    "trackingCode": {
      "name": "trackingCode",
      "maxLength": 80
    }
  },
  "seedLaunchContent": {},
  "seedProgressiveUpdate": {},
  "seedReviewsExpansion": {},
  "seedReviewVideos": {},
  "seedReviewMedia2": {},
  "refreshReviewDates": {},
  "groupReviewVideosWithPhotos": {},
  "trackAffiliateClick": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    }
  },
  "affiliateLogin": {
    "identifier": {
      "name": "identifier",
      "minLength": 2,
      "required": true,
      "maxLength": 160
    },
    "password": {
      "name": "password",
      "minLength": 1,
      "required": true,
      "maxLength": 200
    }
  },
  "activateAffiliateAccess": {
    "token": {
      "name": "token",
      "minLength": 20,
      "required": true,
      "maxLength": 200
    },
    "password": {
      "name": "password",
      "minLength": 8,
      "required": true,
      "maxLength": 200
    }
  },
  "logoutAffiliate": {
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    }
  },
  "createAffiliateAccessLink": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    }
  },
  "getAffiliatePanel": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    }
  },
  "createAffiliateCoupon": {
    "affiliateCode": {
      "name": "affiliateCode",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "code": {
      "name": "code",
      "minLength": 3,
      "required": true,
      "maxLength": 30
    },
    "percent": {
      "name": "percent",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1,
      "max": 90
    },
    "productSlug": {
      "name": "productSlug",
      "maxLength": 80
    }
  },
  "setAffiliateCouponActive": {
    "affiliateCode": {
      "name": "affiliateCode",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "code": {
      "name": "code",
      "minLength": 1,
      "required": true,
      "maxLength": 30
    },
    "active": {
      "name": "active"
    }
  },
  "getAffiliatePixels": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    }
  },
  "saveAffiliatePixels": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "metaPixelId": {
      "name": "metaPixelId",
      "maxLength": 30
    },
    "googleAdsId": {
      "name": "googleAdsId",
      "maxLength": 30
    },
    "tiktokPixelId": {
      "name": "tiktokPixelId",
      "maxLength": 30
    }
  },
  "saveAffiliateBranding": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "customLogoUrl": {
      "name": "customLogoUrl",
      "maxLength": 2000
    },
    "customStoreName": {
      "name": "customStoreName",
      "maxLength": 60
    }
  },
  "saveAffiliatePayoutAccount": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "pixType": {
      "name": "pixType"
    },
    "pixKey": {
      "name": "pixKey",
      "maxLength": 120
    },
    "pixHolder": {
      "name": "pixHolder",
      "maxLength": 100
    },
    "bankName": {
      "name": "bankName",
      "maxLength": 80
    },
    "bankAgency": {
      "name": "bankAgency",
      "maxLength": 20
    },
    "bankAccount": {
      "name": "bankAccount",
      "maxLength": 30
    },
    "bankType": {
      "name": "bankType"
    },
    "bankHolder": {
      "name": "bankHolder",
      "maxLength": 100
    },
    "bankDocument": {
      "name": "bankDocument",
      "maxLength": 20
    }
  },
  "requestAffiliateWithdrawal": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "amountCents": {
      "name": "amountCents",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1,
      "max": 100000000
    },
    "method": {
      "name": "method"
    }
  },
  "listWithdrawalsAdmin": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "decideWithdrawalAdmin": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "decision": {
      "name": "decision"
    },
    "reason": {
      "name": "reason",
      "maxLength": 300
    }
  },
  "saveAffiliateStoreCustomization": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "offer": {
      "topBarEnabled": {
        "name": "topBarEnabled"
      },
      "showMarquee": {
        "name": "showMarquee"
      },
      "showOfferBar": {
        "name": "showOfferBar"
      },
      "namePt": {
        "name": "namePt",
        "maxLength": 120
      },
      "nameEn": {
        "name": "nameEn",
        "maxLength": 120
      },
      "nameEs": {
        "name": "nameEs",
        "maxLength": 120
      },
      "subtitlePt": {
        "name": "subtitlePt",
        "maxLength": 200
      },
      "subtitleEn": {
        "name": "subtitleEn",
        "maxLength": 200
      },
      "subtitleEs": {
        "name": "subtitleEs",
        "maxLength": 200
      },
      "marqueePt": {
        "name": "marqueePt",
        "maxLength": 120
      },
      "marqueeEn": {
        "name": "marqueeEn",
        "maxLength": 120
      },
      "marqueeEs": {
        "name": "marqueeEs",
        "maxLength": 120
      },
      "countdownMode": {
        "name": "countdownMode"
      },
      "countdownEndsAt": {
        "name": "countdownEndsAt",
        "maxLength": 40
      }
    },
    "buttons": {
      "buyNowPt": {
        "name": "buyNowPt",
        "maxLength": 40
      },
      "buyNowEn": {
        "name": "buyNowEn",
        "maxLength": 40
      },
      "buyNowEs": {
        "name": "buyNowEs",
        "maxLength": 40
      },
      "addToBagPt": {
        "name": "addToBagPt",
        "maxLength": 40
      },
      "addToBagEn": {
        "name": "addToBagEn",
        "maxLength": 40
      },
      "addToBagEs": {
        "name": "addToBagEs",
        "maxLength": 40
      },
      "color": {
        "name": "color",
        "maxLength": 7
      }
    },
    "reset": {
      "name": "reset"
    }
  },
  "importAffiliateProduct": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "url": {
      "name": "url",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "market": {
      "name": "market"
    },
    "language": {
      "name": "language"
    }
  },
  "saveAffiliateImport": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "slug": {
      "name": "slug",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    },
    "priceCents": {
      "name": "priceCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "title": {
      "name": "title",
      "maxLength": 200
    },
    "description": {
      "name": "description",
      "maxLength": 20000
    },
    "photos": {
      "name": "photos",
      "maxLength": 2000
    },
    "descriptionImage": {
      "name": "descriptionImage",
      "maxLength": 2000
    },
    "beforeAfter": {
      "before": {
        "name": "before"
      },
      "after": {
        "name": "after"
      }
    },
    "compareAtCents": {
      "name": "compareAtCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "subtitle": {
      "name": "subtitle",
      "maxLength": 220
    },
    "category": {
      "name": "category",
      "maxLength": 80
    },
    "videoUrl": {
      "name": "videoUrl",
      "maxLength": 2000
    },
    "specs": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "variations": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "descriptionBlocks": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "importedReviews": {
      "name": {
        "name": "name"
      },
      "rating": {
        "name": "rating",
        "type": "number",
        "step": "any"
      },
      "title": {
        "name": "title"
      },
      "body": {
        "name": "body"
      },
      "titleEn": {
        "name": "titleEn"
      },
      "bodyEn": {
        "name": "bodyEn"
      },
      "titleEs": {
        "name": "titleEs"
      },
      "bodyEs": {
        "name": "bodyEs"
      },
      "photoUrl": {
        "name": "photoUrl"
      },
      "videoUrl": {
        "name": "videoUrl"
      },
      "date": {
        "name": "date"
      }
    },
    "badges": {
      "name": "badges",
      "minLength": 1,
      "maxLength": 40
    },
    "quantityTiers": {
      "minQty": {
        "name": "minQty",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 99
      },
      "percent": {
        "name": "percent",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 90
      }
    },
    "freeShipping": {
      "name": "freeShipping"
    },
    "titleEn": {
      "name": "titleEn",
      "maxLength": 200
    },
    "subtitleEn": {
      "name": "subtitleEn",
      "maxLength": 220
    },
    "descriptionEn": {
      "name": "descriptionEn",
      "maxLength": 20000
    },
    "specsEn": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "variationsEn": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "descriptionBlocksEn": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "priceUsdCents": {
      "name": "priceUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "compareAtUsdCents": {
      "name": "compareAtUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    }
  },
  "deleteAffiliateImport": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "slug": {
      "name": "slug",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    }
  },
  "listAffiliateSales": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    }
  },
  "setAffiliateCommissionPaid": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "orderCode": {
      "name": "orderCode",
      "minLength": 3,
      "required": true,
      "maxLength": 40
    },
    "paid": {
      "name": "paid"
    }
  },
  "saveAffiliateProduct": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "productSlug": {
      "name": "productSlug",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    },
    "customPriceCents": {
      "name": "customPriceCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "customTitle": {
      "name": "customTitle",
      "maxLength": 200
    },
    "customDescription": {
      "name": "customDescription",
      "maxLength": 20000
    },
    "customTitleEn": {
      "name": "customTitleEn",
      "maxLength": 200
    },
    "customDescriptionEn": {
      "name": "customDescriptionEn",
      "maxLength": 20000
    },
    "customPhotos": {
      "name": "customPhotos",
      "maxLength": 2000
    },
    "customDescriptionImage": {
      "name": "customDescriptionImage",
      "maxLength": 2000
    },
    "customBeforeAfter": {
      "before": {
        "name": "before"
      },
      "after": {
        "name": "after"
      }
    },
    "customSubtitle": {
      "name": "customSubtitle",
      "maxLength": 220
    },
    "customSubtitleEn": {
      "name": "customSubtitleEn",
      "maxLength": 220
    },
    "customCompareAtCents": {
      "name": "customCompareAtCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "customPriceUsdCents": {
      "name": "customPriceUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "customCompareAtUsdCents": {
      "name": "customCompareAtUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "customVideoUrl": {
      "name": "customVideoUrl",
      "maxLength": 2000
    },
    "customBadges": {
      "name": "customBadges",
      "minLength": 1,
      "maxLength": 40
    },
    "customCategory": {
      "name": "customCategory",
      "maxLength": 80
    },
    "customSpecs": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "customSpecsEn": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "customVariations": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "customVariationsEn": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "customDescriptionBlocks": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "customDescriptionBlocksEn": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "customImportedReviews": {
      "name": {
        "name": "name"
      },
      "rating": {
        "name": "rating",
        "type": "number",
        "step": "any"
      },
      "title": {
        "name": "title"
      },
      "body": {
        "name": "body"
      },
      "titleEn": {
        "name": "titleEn"
      },
      "bodyEn": {
        "name": "bodyEn"
      },
      "titleEs": {
        "name": "titleEs"
      },
      "bodyEs": {
        "name": "bodyEs"
      },
      "photoUrl": {
        "name": "photoUrl"
      },
      "videoUrl": {
        "name": "videoUrl"
      },
      "date": {
        "name": "date"
      }
    },
    "customCleared": {
      "name": "customCleared",
      "maxLength": 40
    },
    "customQuantityTiers": {
      "minQty": {
        "name": "minQty",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 99
      },
      "percent": {
        "name": "percent",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 90
      }
    },
    "customFreeShipping": {
      "name": "customFreeShipping"
    },
    "paused": {
      "name": "paused"
    }
  },
  "listAffiliates": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "registerAffiliate": {
    "name": {
      "name": "name",
      "minLength": 2,
      "required": true,
      "maxLength": 100
    },
    "whatsapp": {
      "name": "whatsapp",
      "minLength": 10,
      "required": true,
      "maxLength": 20
    },
    "email": {
      "name": "email",
      "maxLength": 160,
      "type": "email",
      "required": true
    },
    "password": {
      "name": "password",
      "minLength": 8,
      "required": true,
      "maxLength": 200
    },
    "trafficSources": {
      "name": "trafficSources"
    },
    "trafficProfile": {
      "name": "trafficProfile",
      "minLength": 2,
      "required": true,
      "maxLength": 200
    },
    "trafficOther": {
      "name": "trafficOther",
      "maxLength": 200
    }
  },
  "getAffiliateCustomers": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    }
  },
  "createAssistedCheckoutLink": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "kind": {
      "name": "kind"
    },
    "ref": {
      "name": "ref",
      "minLength": 1,
      "required": true,
      "maxLength": 60
    }
  },
  "resolveAssistedCheckoutLink": {
    "token": {
      "name": "token",
      "minLength": 10,
      "required": true,
      "maxLength": 80
    }
  },
  "setAffiliateCustomerAccess": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "enabled": {
      "name": "enabled"
    }
  },
  "registerCouponLead": {
    "name": {
      "name": "name",
      "minLength": 2,
      "required": true,
      "maxLength": 100
    },
    "email": {
      "name": "email",
      "maxLength": 160,
      "type": "email",
      "required": true
    },
    "whatsapp": {
      "name": "whatsapp",
      "maxLength": 30
    },
    "affiliateCode": {
      "name": "affiliateCode",
      "maxLength": 40
    },
    "contactConsent": {
      "name": "contactConsent"
    },
    "locale": {
      "name": "locale"
    },
    "market": {
      "name": "market"
    },
    "currency": {
      "name": "currency"
    },
    "attribution": {
      "utmSource": {
        "name": "utmSource",
        "maxLength": 200
      },
      "utmMedium": {
        "name": "utmMedium",
        "maxLength": 200
      },
      "utmCampaign": {
        "name": "utmCampaign",
        "maxLength": 200
      },
      "utmContent": {
        "name": "utmContent",
        "maxLength": 200
      },
      "utmTerm": {
        "name": "utmTerm",
        "maxLength": 200
      },
      "referrer": {
        "name": "referrer",
        "maxLength": 500
      },
      "landingPage": {
        "name": "landingPage",
        "maxLength": 300
      },
      "clickId": {
        "name": "clickId",
        "maxLength": 200
      }
    }
  },
  "submitSupportMessage": {
    "name": {
      "name": "name",
      "minLength": 2,
      "required": true,
      "maxLength": 100
    },
    "email": {
      "name": "email",
      "maxLength": 160,
      "type": "email",
      "required": true
    },
    "orderCode": {
      "name": "orderCode",
      "maxLength": 40
    },
    "message": {
      "name": "message",
      "minLength": 5,
      "required": true,
      "maxLength": 2000
    },
    "locale": {
      "name": "locale"
    },
    "market": {
      "name": "market"
    },
    "currency": {
      "name": "currency"
    },
    "pageUrl": {
      "name": "pageUrl",
      "maxLength": 500
    }
  },
  "listSupportMessages": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "setAffiliateCommission": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "percent": {
      "name": "percent",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 0,
      "max": 90
    },
    "feePercent": {
      "name": "feePercent",
      "type": "number",
      "step": "any",
      "min": 0,
      "max": 90
    },
    "applyToAll": {
      "name": "applyToAll"
    }
  },
  "upsertAffiliate": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "min": 1
    },
    "name": {
      "name": "name",
      "minLength": 2,
      "required": true,
      "maxLength": 100
    },
    "email": {
      "name": "email",
      "maxLength": 160
    },
    "whatsapp": {
      "name": "whatsapp",
      "maxLength": 30
    },
    "commissionPercent": {
      "name": "commissionPercent",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 0,
      "max": 90
    },
    "active": {
      "name": "active"
    }
  },
  "deleteAffiliate": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    }
  },
  "trackProductClick": {
    "slug": {
      "name": "slug",
      "minLength": 1,
      "required": true,
      "maxLength": 120
    },
    "title": {
      "name": "title",
      "maxLength": 200
    }
  },
  "updateWhatsAppTemplates": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "templates": {
      "id": {
        "name": "id",
        "minLength": 1,
        "maxLength": 60
      },
      "title": {
        "name": "title",
        "minLength": 1,
        "maxLength": 80
      },
      "body": {
        "name": "body",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "welcomeMessage": {
      "name": "welcomeMessage",
      "minLength": 1,
      "required": true,
      "maxLength": 500
    }
  },
  "trackVisit": {
    "utmSource": {
      "name": "utmSource",
      "maxLength": 200
    },
    "utmMedium": {
      "name": "utmMedium",
      "maxLength": 200
    },
    "utmCampaign": {
      "name": "utmCampaign",
      "maxLength": 200
    },
    "referrer": {
      "name": "referrer",
      "maxLength": 500
    },
    "landingPage": {
      "name": "landingPage",
      "maxLength": 300
    }
  },
  "trackFunnelMetric": {
    "event": {
      "name": "event"
    },
    "contentId": {
      "name": "contentId",
      "maxLength": 200
    },
    "contentName": {
      "name": "contentName",
      "maxLength": 200
    },
    "valueCents": {
      "name": "valueCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "currency": {
      "name": "currency",
      "maxLength": 10
    },
    "isAdmin": {
      "name": "isAdmin"
    },
    "utmSource": {
      "name": "utmSource",
      "maxLength": 200
    },
    "utmMedium": {
      "name": "utmMedium",
      "maxLength": 200
    },
    "utmCampaign": {
      "name": "utmCampaign",
      "maxLength": 200
    },
    "utmContent": {
      "name": "utmContent",
      "maxLength": 200
    },
    "hasClickId": {
      "name": "hasClickId"
    },
    "referrerHost": {
      "name": "referrerHost",
      "maxLength": 200
    },
    "landingPage": {
      "name": "landingPage",
      "maxLength": 300
    }
  },
  "getDashboard": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "from": {
      "name": "from",
      "maxLength": 10
    },
    "to": {
      "name": "to",
      "maxLength": 10
    }
  },
  "importProduct": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "url": {
      "name": "url",
      "maxLength": 2000,
      "type": "url",
      "required": true
    },
    "market": {
      "name": "market"
    },
    "language": {
      "name": "language"
    }
  },
  "listImported": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "deleteImported": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    }
  },
  "createImportedManual": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "title": {
      "name": "title",
      "minLength": 1,
      "required": true,
      "maxLength": 200
    },
    "supplier": {
      "name": "supplier",
      "maxLength": 40
    },
    "priceCents": {
      "name": "priceCents",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 0,
      "max": 100000000
    },
    "compareAtCents": {
      "name": "compareAtCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "description": {
      "name": "description",
      "maxLength": 20000
    },
    "photos": {
      "name": "photos",
      "maxLength": 2000
    },
    "market": {
      "name": "market"
    },
    "language": {
      "name": "language"
    },
    "specs": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "descriptionImage": {
      "name": "descriptionImage",
      "maxLength": 2000
    },
    "beforeAfter": {
      "before": {
        "name": "before"
      },
      "after": {
        "name": "after"
      }
    },
    "importedReviews": {
      "name": {
        "name": "name"
      },
      "rating": {
        "name": "rating",
        "type": "number",
        "step": "any"
      },
      "title": {
        "name": "title"
      },
      "body": {
        "name": "body"
      },
      "titleEn": {
        "name": "titleEn"
      },
      "bodyEn": {
        "name": "bodyEn"
      },
      "titleEs": {
        "name": "titleEs"
      },
      "bodyEs": {
        "name": "bodyEs"
      },
      "photoUrl": {
        "name": "photoUrl"
      },
      "videoUrl": {
        "name": "videoUrl"
      },
      "date": {
        "name": "date"
      }
    }
  },
  "updateImported": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "title": {
      "name": "title",
      "minLength": 1,
      "maxLength": 200
    },
    "supplier": {
      "name": "supplier",
      "maxLength": 40
    },
    "priceCents": {
      "name": "priceCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "compareAtCents": {
      "name": "compareAtCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "description": {
      "name": "description",
      "maxLength": 20000
    },
    "photos": {
      "name": "photos",
      "maxLength": 2000
    },
    "market": {
      "name": "market"
    },
    "language": {
      "name": "language"
    },
    "specs": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "descriptionImage": {
      "name": "descriptionImage",
      "maxLength": 2000
    },
    "beforeAfter": {
      "before": {
        "name": "before"
      },
      "after": {
        "name": "after"
      }
    },
    "importedReviews": {
      "name": {
        "name": "name"
      },
      "rating": {
        "name": "rating",
        "type": "number",
        "step": "any"
      },
      "title": {
        "name": "title"
      },
      "body": {
        "name": "body"
      },
      "titleEn": {
        "name": "titleEn"
      },
      "bodyEn": {
        "name": "bodyEn"
      },
      "titleEs": {
        "name": "titleEs"
      },
      "bodyEs": {
        "name": "bodyEs"
      },
      "photoUrl": {
        "name": "photoUrl"
      },
      "videoUrl": {
        "name": "videoUrl"
      },
      "date": {
        "name": "date"
      }
    },
    "subtitle": {
      "name": "subtitle",
      "maxLength": 220
    },
    "category": {
      "name": "category",
      "maxLength": 80
    },
    "videoUrl": {
      "name": "videoUrl",
      "maxLength": 2000
    },
    "variations": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "descriptionBlocks": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "badges": {
      "name": "badges",
      "minLength": 1,
      "maxLength": 40
    },
    "quantityTiers": {
      "minQty": {
        "name": "minQty",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 99
      },
      "percent": {
        "name": "percent",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 90
      }
    },
    "freeShipping": {
      "name": "freeShipping"
    },
    "titleEn": {
      "name": "titleEn",
      "maxLength": 200
    },
    "subtitleEn": {
      "name": "subtitleEn",
      "maxLength": 220
    },
    "descriptionEn": {
      "name": "descriptionEn",
      "maxLength": 20000
    },
    "specsEn": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "variationsEn": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "descriptionBlocksEn": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "priceUsdCents": {
      "name": "priceUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "compareAtUsdCents": {
      "name": "compareAtUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "note": {
      "name": "note",
      "maxLength": 500
    }
  },
  "publishImported": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    }
  },
  "getCatalogProduct": {
    "slug": {
      "name": "slug",
      "minLength": 1,
      "required": true,
      "maxLength": 80
    },
    "refCode": {
      "name": "refCode",
      "maxLength": 40
    }
  },
  "getPublicCatalog": {
    "market": {
      "name": "market"
    },
    "refCode": {
      "name": "refCode",
      "maxLength": 40
    }
  },
  "getVitrine": {
    "accessCode": {
      "name": "accessCode",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "market": {
      "name": "market"
    }
  },
  "listCatalogAdmin": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    }
  },
  "moveCatalogProduct": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "direction": {
      "name": "direction"
    }
  },
  "updateCatalogProduct": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    },
    "title": {
      "name": "title",
      "minLength": 1,
      "required": true,
      "maxLength": 200
    },
    "priceCents": {
      "name": "priceCents",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 0,
      "max": 100000000
    },
    "compareAtCents": {
      "name": "compareAtCents",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 0,
      "max": 100000000
    },
    "active": {
      "name": "active"
    },
    "market": {
      "name": "market"
    },
    "language": {
      "name": "language"
    },
    "subtitle": {
      "name": "subtitle",
      "maxLength": 200
    },
    "description": {
      "name": "description",
      "maxLength": 20000
    },
    "photos": {
      "name": "photos",
      "maxLength": 2000
    },
    "descriptionImage": {
      "name": "descriptionImage",
      "maxLength": 2000
    },
    "beforeAfter": {
      "before": {
        "name": "before"
      },
      "after": {
        "name": "after"
      }
    },
    "specs": {
      "label": {
        "name": "label",
        "minLength": 1,
        "maxLength": 80
      },
      "value": {
        "name": "value",
        "minLength": 1,
        "maxLength": 200
      }
    },
    "badges": {
      "name": "badges",
      "minLength": 1,
      "maxLength": 40
    },
    "category": {
      "name": "category",
      "maxLength": 80
    },
    "variations": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "quantityTiers": {
      "minQty": {
        "name": "minQty",
        "type": "number",
        "step": 1,
        "min": 1,
        "max": 99
      },
      "percent": {
        "name": "percent",
        "type": "number",
        "step": 1,
        "min": 0,
        "max": 90
      }
    },
    "freeShipping": {
      "name": "freeShipping"
    },
    "videoUrl": {
      "name": "videoUrl",
      "maxLength": 2000
    },
    "descriptionBlocks": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "commissionType": {
      "name": "commissionType"
    },
    "commissionValue": {
      "name": "commissionValue",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "importedReviews": {
      "name": {
        "name": "name"
      },
      "rating": {
        "name": "rating",
        "type": "number",
        "step": "any"
      },
      "title": {
        "name": "title"
      },
      "body": {
        "name": "body"
      },
      "titleEn": {
        "name": "titleEn"
      },
      "bodyEn": {
        "name": "bodyEn"
      },
      "titleEs": {
        "name": "titleEs"
      },
      "bodyEs": {
        "name": "bodyEs"
      },
      "photoUrl": {
        "name": "photoUrl"
      },
      "videoUrl": {
        "name": "videoUrl"
      },
      "date": {
        "name": "date"
      }
    },
    "titleEn": {
      "name": "titleEn",
      "maxLength": 200
    },
    "subtitleEn": {
      "name": "subtitleEn",
      "maxLength": 220
    },
    "descriptionEn": {
      "name": "descriptionEn",
      "maxLength": 20000
    },
    "specsEn": {
      "label": {
        "name": "label"
      },
      "value": {
        "name": "value"
      }
    },
    "variationsEn": {
      "name": {
        "name": "name"
      },
      "options": {
        "label": {
          "name": "label"
        },
        "priceDeltaCents": {
          "name": "priceDeltaCents",
          "type": "number",
          "step": "any"
        },
        "photo": {
          "name": "photo"
        }
      }
    },
    "descriptionBlocksEn": {
      "type": {
        "name": "type"
      },
      "content": {
        "name": "content",
        "maxLength": 4000
      }
    },
    "priceUsdCents": {
      "name": "priceUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    },
    "compareAtUsdCents": {
      "name": "compareAtUsdCents",
      "type": "number",
      "step": 1,
      "min": 0,
      "max": 100000000
    }
  },
  "deleteCatalogProduct": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "id": {
      "name": "id",
      "type": "number",
      "step": 1,
      "required": true,
      "min": 1
    }
  },
  "seedVitrineFromImports": {},
  "restoreBrushPage": {},
  "runAssistantCommand": {
    "pin": {
      "name": "pin",
      "minLength": 1,
      "required": true,
      "maxLength": 40
    },
    "command": {
      "name": "command",
      "minLength": 1,
      "required": true,
      "maxLength": 2000
    },
    "confirm": {
      "name": "confirm"
    }
  },
  "runAffiliateAssistantCommand": {
    "code": {
      "name": "code",
      "minLength": 2,
      "required": true,
      "maxLength": 40
    },
    "sessionToken": {
      "name": "sessionToken",
      "maxLength": 200
    },
    "command": {
      "name": "command",
      "minLength": 1,
      "required": true,
      "maxLength": 2000
    },
    "confirm": {
      "name": "confirm"
    }
  }
} as const;
