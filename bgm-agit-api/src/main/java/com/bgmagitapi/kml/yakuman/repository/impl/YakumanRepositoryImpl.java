package com.bgmagitapi.kml.yakuman.repository.impl;

import com.bgmagitapi.origin.entity.enumeration.BgmAgitCommonType;
import com.bgmagitapi.origin.entity.enumeration.BgmAgitSocialType;
import com.bgmagitapi.origin.file.enums.FileStatus;
import com.bgmagitapi.origin.file.enums.FileType;
import com.bgmagitapi.kml.record.dto.response.QRecordGetDetailResponse_YakumanList;
import com.bgmagitapi.kml.record.dto.response.QRecordGetResponse_YakumanInfo;
import com.bgmagitapi.kml.record.dto.response.RecordGetDetailResponse;
import com.bgmagitapi.kml.record.dto.response.RecordGetResponse;
import com.bgmagitapi.kml.yakuman.dto.response.QYakumanDetailGetResponse;
import com.bgmagitapi.kml.yakuman.dto.response.QYakumanGetResponse;
import com.bgmagitapi.kml.yakuman.dto.response.YakumanDetailGetResponse;
import com.bgmagitapi.kml.yakuman.dto.response.YakumanGetResponse;
import com.bgmagitapi.kml.yakuman.entity.Yakuman;
import com.bgmagitapi.kml.yakuman.repository.query.YakumanQueryRepository;
import com.querydsl.core.types.Ops;
import com.querydsl.core.types.Predicate;
import com.querydsl.core.types.dsl.BooleanExpression;
import com.querydsl.core.types.dsl.CaseBuilder;
import com.querydsl.core.types.dsl.Expressions;
import com.querydsl.core.types.dsl.NumberExpression;
import com.querydsl.jpa.impl.JPAQuery;
import com.querydsl.jpa.impl.JPAQueryFactory;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.util.StringUtils;


import java.util.List;

import static com.bgmagitapi.origin.entity.QBgmAgitCommonFile.bgmAgitCommonFile;
import static com.bgmagitapi.origin.entity.QBgmAgitMember.bgmAgitMember;
import static com.bgmagitapi.origin.file.entity.QBgmAgitFile.bgmAgitFile;
import static com.bgmagitapi.kml.yakuman.entity.QYakuman.yakuman;

@RequiredArgsConstructor
public class YakumanRepositoryImpl implements YakumanQueryRepository {
    
    private final JPAQueryFactory queryFactory;
    
    @Override
    public List<RecordGetDetailResponse.YakumanList> findByMatchsYakuman(Long id) {
        return queryFactory
                .select(
                        new QRecordGetDetailResponse_YakumanList(
                                yakuman.id,
                                bgmAgitMember.bgmAgitMemberId,
                                bgmAgitMember.bgmAgitMemberNickname,
                                yakuman.yakumanName,
                                yakuman.yakumanCont,
                                bgmAgitCommonFile.bgmAgitCommonFileUrl,
                                bgmAgitFile.id
                        )
                )
                .from(yakuman)
                .leftJoin(bgmAgitCommonFile)
                .on(yakuman.id.eq(bgmAgitCommonFile.bgmAgitCommonFileTargetId), bgmAgitCommonFile.bgmAgitCommonFileType.eq(BgmAgitCommonType.YAKUMAN))
                .leftJoin(bgmAgitFile)
                .on(yakuman.id.eq(bgmAgitFile.targetId),
                        bgmAgitFile.fileType.eq(FileType.YAKUMAN),
                        bgmAgitFile.fileStatus.eq(FileStatus.COMPLETE))
                .leftJoin(yakuman.member, bgmAgitMember)
                .where(yakuman.matchs.id.eq(id))
                .fetch();
    }
    
    @Override
    public List<RecordGetResponse.YakumanInfo> findByMatchsIds(List<Long> matchsIds) {
        if (matchsIds == null || matchsIds.isEmpty()) {
            return java.util.Collections.emptyList();
        }
        return queryFactory
                .select(
                        new QRecordGetResponse_YakumanInfo(
                                yakuman.matchs.id,
                                bgmAgitMember.bgmAgitMemberNickname,
                                yakuman.yakumanName,
                                bgmAgitCommonFile.bgmAgitCommonFileUrl,
                                bgmAgitFile.id
                        )
                )
                .from(yakuman)
                .leftJoin(bgmAgitCommonFile)
                .on(yakuman.id.eq(bgmAgitCommonFile.bgmAgitCommonFileTargetId), bgmAgitCommonFile.bgmAgitCommonFileType.eq(BgmAgitCommonType.YAKUMAN))
                .leftJoin(bgmAgitFile)
                .on(yakuman.id.eq(bgmAgitFile.targetId),
                        bgmAgitFile.fileType.eq(FileType.YAKUMAN),
                        bgmAgitFile.fileStatus.eq(FileStatus.COMPLETE))
                .leftJoin(yakuman.member, bgmAgitMember)
                .where(yakuman.matchs.id.in(matchsIds))
                .fetch();
    }

    @Override
    public List<Yakuman> findByYakumanMatchesId(Long matchsId) {
        return queryFactory
                .selectFrom(yakuman)
                .where(yakuman.matchs.id.eq(matchsId))
                .fetch();
    }
    
    @Override
    public Page<YakumanGetResponse> getPivotYakuman(String nickName, Pageable pageable) {
        
        NumberExpression<Long> countedYakuman = countOf("헤아림 역만");
        NumberExpression<Long> suuankou       = countOf("사암각");
        NumberExpression<Long> suukantsu      = countOf("사깡즈");
        NumberExpression<Long> kokushiMusou   = countOf("국사무쌍");
        NumberExpression<Long> daisangen      = countOf("대삼원");
        NumberExpression<Long> tenhou         = countOf("천화");
        NumberExpression<Long> chiihou        = countOf("지화");
        NumberExpression<Long> chuurenPoutou  = countOf("구련보등");
        NumberExpression<Long> ryuuiisou      = countOf("녹일색");
        NumberExpression<Long> chinroutou     = countOf("청노두");
        NumberExpression<Long> tsuuiisou      = countOf("자일색");
        NumberExpression<Long> shousuushii    = countOf("소사희");
        NumberExpression<Long> daisuushii     = countOf("대사희");
        NumberExpression<Long> kokushi13Wait  = countOf("국사무쌍 13면 대기");
        NumberExpression<Long> pureChuuren    = countOf("순정 구련보등");
        NumberExpression<Long> suuankouTanki  = countOf("사암각 단기");
        NumberExpression<Long> sharin         = countOf("사리엔커");
        
        // 역만이 겹친 화료는 한 행에 "대삼원,자일색" 처럼 들어 있으므로 합계는 행 수가 아니라 이름 수다(더블 역만 = 2)
        NumberExpression<Long> total = Expressions.numberTemplate(Long.class,
                "SUM(CASE WHEN {0} IS NULL THEN 0 ELSE LENGTH({0}) - LENGTH(REPLACE({0}, ',', '')) + 1 END)",
                yakuman.yakumanName);
        
        List<YakumanGetResponse> content = queryFactory
                .select(new QYakumanGetResponse(
                        bgmAgitMember.bgmAgitMemberId,
                        bgmAgitMember.bgmAgitMemberNickname,
                        total,
                        countedYakuman,
                        suukantsu,
                        suuankou,
                        kokushiMusou,
                        daisangen,
                        tenhou,
                        chiihou,
                        chuurenPoutou,
                        ryuuiisou,
                        chinroutou,
                        tsuuiisou,
                        shousuushii,
                        daisuushii,
                        kokushi13Wait,
                        pureChuuren,
                        suuankouTanki,
                        sharin
                ))
                .from(bgmAgitMember)
                .leftJoin(yakuman)
                .on(
                        yakuman.member.bgmAgitMemberId.eq(bgmAgitMember.bgmAgitMemberId),
                        // 삭제된 대국에 속한 역만은 집계에서 제외
                        yakuman.matchs.delStatus.ne("Y")
                )
                .where(bgmAgitMember.socialType.eq(BgmAgitSocialType.MAHJONG), whereNickName(nickName))
                .groupBy(bgmAgitMember.bgmAgitMemberId, bgmAgitMember.bgmAgitMemberNickname)
                .orderBy(total.desc())
                .offset(pageable.getOffset())     // 핵심
                .limit(pageable.getPageSize())    // 핵심
                .fetch();
        
        // count 쿼리
        JPAQuery<Long> countQuery = queryFactory
                .select(bgmAgitMember.count())
                .from(bgmAgitMember)
                .where(bgmAgitMember.socialType.eq(BgmAgitSocialType.MAHJONG), whereNickName(nickName));
        
        return PageableExecutionUtils.getPage(content, pageable, countQuery::fetchOne);
    }
    
    
    @Override
    public Page<YakumanDetailGetResponse> getYakuman(Pageable pageable) {

        // 1) 페이지에 해당하는 yakuman id만 먼저 가져오기 (삭제된 대국 제외)
        List<Long> ids = queryFactory
                .select(yakuman.id)
                .from(yakuman)
                .where(yakuman.matchs.delStatus.ne("Y"))
                .orderBy(yakuman.id.desc())
                .offset(pageable.getOffset())
                .limit(pageable.getPageSize())
                .fetch();

        if (ids.isEmpty()) {
            return new PageImpl<>(List.of(), pageable, 0);
        }

        JPAQuery<Long> countQuery = queryFactory
                .select(yakuman.count())
                .from(yakuman)
                .where(yakuman.matchs.delStatus.ne("Y"));
        
        
        List<YakumanDetailGetResponse> content = queryFactory
                .select(new QYakumanDetailGetResponse(
                        bgmAgitMember.bgmAgitMemberNickname,
                        yakuman.yakumanName,
                        yakuman.yakumanCont,
                        bgmAgitCommonFile.bgmAgitCommonFileUrl,
                        bgmAgitFile.id,
                        yakuman.matchs.id,
                        yakuman.registDate
                ))
                .from(yakuman)
                .join(yakuman.member, bgmAgitMember)
                .leftJoin(bgmAgitCommonFile)
                .on(
                        bgmAgitCommonFile.bgmAgitCommonFileTargetId.eq(yakuman.id),
                        bgmAgitCommonFile.bgmAgitCommonFileType.eq(BgmAgitCommonType.YAKUMAN)
                )
                .leftJoin(bgmAgitFile)
                .on(
                        bgmAgitFile.targetId.eq(yakuman.id),
                        bgmAgitFile.fileType.eq(FileType.YAKUMAN),
                        bgmAgitFile.fileStatus.eq(FileStatus.COMPLETE)
                )
                .where(yakuman.id.in(ids))
                .orderBy(yakuman.id.desc())
                .fetch();
        
        return PageableExecutionUtils.getPage(content,pageable,countQuery::fetchOne);
    }
    
    /** 그 역만 종류가 들어간 행 수 — 단독("대삼원")이든 겹친 화료("대삼원,자일색")든 1개로 센다. */
    private NumberExpression<Long> countOf(String name) {
        String sep = Yakuman.NAME_SEPARATOR;
        BooleanExpression contains = yakuman.yakumanName.eq(name)
                .or(yakuman.yakumanName.startsWith(name + sep))
                .or(yakuman.yakumanName.endsWith(sep + name))
                .or(yakuman.yakumanName.contains(sep + name + sep));
        return sumCase(contains);
    }
    
    private NumberExpression<Long> sumCase(BooleanExpression cond) {
        return Expressions.numberOperation(Long.class, Ops.AggOps.SUM_AGG, new CaseBuilder().when(cond).then(1L).otherwise(0L));
    }
    
    private BooleanExpression whereNickName(String nickName) {
        if(!StringUtils.hasText(nickName)){
            return null;
        }
        return bgmAgitMember.bgmAgitMemberNickname.like("%"+nickName+"%");
    }
}
