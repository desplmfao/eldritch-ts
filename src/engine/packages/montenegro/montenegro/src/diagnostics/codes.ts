'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/diagnostics/codes.ts
 */

export enum ErrorCode {
   // 000 - 099: internal & system Errors
   E001_InternalCompilerError = 'E001',
   E002_StackUnderflow = 'E002',

   // 100 - 199: syntax & feature support
   E101_UnsupportedFeature = 'E101',
   E102_ComputedPropertyUnsupported = 'E102',
   E103_IllegalTopLevelStatement = 'E103',
   E104_IllegalControlFlow = 'E104', // break/continue outside loop
   E105_InvalidSuperCall = 'E105',
   E106_DuplicateSuperCall = 'E106',
   E107_SuperNotCalled = 'E107',
   E108_DuplicateDefinition = 'E108',
   E109_ImplicitThis = 'E109',

   // 200 - 299: type system and validation
   E201_ExplicitAnyForbidden = 'E201',
   E202_TypeMismatch = 'E202',
   E203_MissingTypeAnnotation = 'E203',
   E204_TypeInferenceFailed = 'E204',
   E205_InterfaceNotImplemented = 'E205',
   E206_UnsupportedType = 'E206',
   E207_ExpressionNoValue = 'E207', // void expression used as value
   E208_GenericSpecializationFailed = 'E208',
   E209_MissingGenericArgument = 'E209',

   // 300 - 399: resolution and symbols
   E301_UndefinedSymbol = 'E301',
   E302_ResolutionFailed = 'E302',
   E303_MemberNotFound = 'E303',
   E304_MissingConstructor = 'E304',
   E305_MemberCollision = 'E305',
   E306_InvalidOverride = 'E306',
   E307_SignatureResolutionFailed = 'E307',

   // 400 - 499: access control and mutability
   E401_ReadonlyAssignment = 'E401',
   E402_PrivateMemberAccess = 'E402',
   E403_ProtectedMemberAccess = 'E403',
   E404_ProtectedNameViolation = 'E404', // using a reserved name
   E405_ShadowingProtectedGlobal = 'E405',
   E406_MissingSetter = 'E406',
   E407_InvalidMemberAccessTarget = 'E407', // like accessing a prop on non-pointer
   E408_UnsafeOptionalAccess = 'E408',
   E409_InvalidAssignmentTarget = 'E409',
   E410_UnsupportedOperation = 'E410', // like using ! on struct
}