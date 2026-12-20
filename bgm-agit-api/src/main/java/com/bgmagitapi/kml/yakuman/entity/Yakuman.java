package com.bgmagitapi.kml.yakuman.entity;

import com.bgmagitapi.origin.entity.BgmAgitMember;
import com.bgmagitapi.origin.entity.mapperd.DateSuperClass;
import com.bgmagitapi.kml.matchs.entity.Matchs;
import com.bgmagitapi.kml.record.dto.request.RecordPutRequest;
import jakarta.persistence.*;
import lombok.*;

import java.util.Arrays;
import java.util.stream.Collectors;

@Table(name = "BGM_AGIT_YAKUMAN")
@Entity
@AllArgsConstructor
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Getter
@Builder
public class Yakuman extends DateSuperClass {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BGM_AGIT_YAKUMAN_ID")
    private Long id;
    
    @JoinColumn(name = "BGM_AGIT_MEMBER_ID")
    @ManyToOne(fetch = FetchType.LAZY)
    private BgmAgitMember member;
    
    @JoinColumn(name = "BGM_AGIT_MATCHS_ID")
    @ManyToOne(fetch = FetchType.LAZY)
    private Matchs matchs;
    
    @Column(name = "BGM_AGIT_YAKUMAN_NAME")
    private String yakumanName;
    
    @Column(name = "BGM_AGIT_YAKUMAN_CONT")
    private String yakumanCont;
    
    /** 한 화료에 겹친 역만(예: 대삼원 + 자일색)을 이어 붙이는 구분자. 역만 종류 이름에는 쉼표가 없다. */
    public static final String NAME_SEPARATOR = ",";
    
    /**
     * 역만 이름을 저장 형식으로 맞춘다 — 쉼표로 나눠 앞뒤 공백·빈 값·중복을 걷고 다시 쉼표로 잇는다.
     * 역만이 겹친 화료는 한 행에 "대삼원,자일색" 처럼 들어가고, 역만 기록 표는 이름마다 1개씩 센다.
     */
    public static String normalizeName(String name) {
        if (name == null) {
            return null;
        }
        return Arrays.stream(name.split(NAME_SEPARATOR))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .collect(Collectors.joining(NAME_SEPARATOR));
    }
    
    public void modify(RecordPutRequest.Yakumans dto, BgmAgitMember bgmAgitMember) {
        this.yakumanName = normalizeName(dto.getYakumanName());
        this.yakumanCont = dto.getYakumanCont();
        this.member = bgmAgitMember;
    }
}
